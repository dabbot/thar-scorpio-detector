# Thar and Scorpio Detector

A fun Android app with one button. Point the camera at the road, press **Start**, and it beeps **DANGER** whenever a Mahindra Thar or Scorpio shows up. A counter in the top right keeps the score.

It is a joke app. It is generous on purpose: a false alarm is fine, a missed Thar is not.

## How it works

- The phone app (`expo/`) takes a small camera snapshot roughly every few seconds while a patrol runs.
- Each snapshot goes to one backend operation, `detectVehicles` (`src/routes/api/public/detect.ts`), which asks an AI vision model how many Thars and Scorpios it sees.
- The phone beeps, flashes DANGER and adds to the counters. A vehicle that stays in view is counted once.
- The AI key stays on the backend and never ships in the app. The phone signs in anonymously before it may call the backend.

## Make your own

Every check costs a little AI usage, so this repository does not come with a shared, ready-to-use backend. You run your own copy and pay for your own usage.

### Option A: import it into Lovable (least setup)

1. On GitHub, choose **Code → Download ZIP**.
2. On the Lovable dashboard, open the **+** menu in the prompt box → **Import project to Lovable** → **Upload code**. (Import is rolling out gradually; if the menu item is missing, your account does not have it yet.)
3. Lovable creates a new project with its own backend, sign-in and AI access, and builds the phone app for you.

### Option B: host it yourself (for developers)

You need three things: a Supabase project, somewhere to run the web backend, and an AI key. You also need [Bun](https://bun.sh).

1. **Supabase**: create a project and turn on **anonymous sign-ins**.
2. **Settings**: copy `.env.example` to `.env` and fill in your Supabase project's values. `.env` is ignored by git; keep it that way. Set `LOVABLE_API_KEY` there for local runs and as a private secret on your host, or edit `src/lib/detect.server.ts` to call another vision model with your own provider key.
3. **Backend**: the repository root is a TanStack Start app.
   ```sh
   bun install
   bun run dev      # local server
   bun run build    # production build (targets Cloudflare Workers)
   ```
   The detection operation is `POST /api/public/detect`. It answers `401` without a signed-in caller.
4. **Identifiers**: replace the placeholders with your own: `project_id` in `supabase/config.toml`, and `slug`, `scheme`, the Android `package` and the iOS `bundleIdentifier` in `expo/app.json`.
5. **Phone app**: in `expo/`, run `bun install`, then build with Expo. The app uses native camera and audio modules, so it needs a development or release build, not Expo Go. Set these at build time:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `EXPO_PUBLIC_LOVABLE_API_URL` (the public address of your backend)

### For maintainers: cutting a public copy

`bash scripts/make-public-copy.sh <empty-folder>` writes a copy of the project with no git history, no `.env` and placeholder identifiers, and refuses to finish if any of the working project's own values remain in it.

## What it costs to run

One check is one AI vision request. A running patrol makes roughly 15 to 20 checks a minute. Put a spending cap on your AI account before you share your copy with anyone.

## Privacy

Camera snapshots are sent to the AI model for recognition only. The app does not save them.

## Built with

Expo (React Native), TanStack Start, Supabase, TypeScript.

## Licence

MIT. See `LICENSE`.
