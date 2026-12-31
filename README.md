# ClassConnect Client App (white-label template)

An [Expo](https://expo.dev) / React Native app for coaching centres running ClassConnect. One codebase, one **brand folder per client**. Teachers manage students, attendance, fees, tests and timetables. Students see their dashboard, scores, attendance, fees and the leaderboard.

Everything that differs between clients lives in `brand/<id>/`:

```
brand/<id>/brand.json   app name, package id, API + website URL, support phone/email, colours
brand/<id>/images/      icon.png, logo.png, favicon.png, splash-icon.png, android-icon-*.png
```

`brand/default` is the blank starting point. `brand/tuitionhub` is the first client.

## Onboard a new client

1. Make sure the client's ClassConnect site is live (its API is `https://<site>/api/v1`).
2. Create the brand:
   ```
   npm run new-client -- --id sunrise --name "Sunrise Classes" \
       --api https://sunrise.example/api/v1 --web https://sunrise.example \
       --primary "#0ea5e9" --phone "+91 9XXXXXXXXX" --email hello@sunrise.example
   ```
3. Replace the placeholder pictures in `brand/sunrise/images/` with the client's logo and icons (keep the file names; icon.png is 1024x1024).
4. Switch to it: `npm run brand -- sunrise`
5. Try it: `npx expo start`
6. Build: `npx eas build -p android --profile preview` (needs `eas login`; set `easProjectId` in the brand file after `eas init`), or locally `npx expo prebuild --platform android` then `cd android && gradlew assembleRelease`.

Always run `npm run brand -- <id>` before starting or building for that client. It copies that client's images into `assets/images/` and writes `src/brand.generated.json`.

## Optional settings in brand.json

| Key | Meaning |
| --- | --- |
| `solutionsApiUrl` | The Solutions tab backend. Defaults to the ClassConnect one. |
| `colors.light` / `colors.dark` | Override any theme colour (`p` is the main colour). |
| `easProjectId` | Expo project id for EAS builds. |
| `splash`, `adaptiveIconBackground` | Splash and Android icon background colours. |

`EXPO_PUBLIC_API_URL` in `.env` overrides `apiUrl` for local testing.

## Notes
- The app signs in with the same ID and password as the client's website.
- Android package ids must be unique per client and cannot change after the first store release.
