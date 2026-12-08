# Musaddiqeen

## Google sign-in

In Supabase Auth URL Configuration, allow `https://ses-mvp.vercel.app/**` and
`musaddiqeen://auth-callback` as redirect URLs. In the Google OAuth client, use the
Supabase project's `https://<project-ref>.supabase.co/auth/v1/callback` as its
authorized redirect URI.

## Android APK releases

Add the GitHub repository secrets `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY`. Pushing any tag whose commit is on `main` builds a
debug APK and attaches it to a GitHub Release.

## iOS app

The iOS project lives in `ios/` (Capacitor 8, Swift Package Manager). On a Mac
with Xcode 26:

```sh
npm ci && npm run build && npx cap sync ios
npx cap open ios   # or: npx cap run ios
```

Push notifications go through Firebase Cloud Messaging, like Android: the app
hands its APNs token to the Firebase SDK and registers the resulting FCM token,
so `send-naql-push` needs no iOS-specific path. To turn it on:

1. In the Apple Developer portal, enable Push Notifications for
   `org.musaddiqeen` and create an APNs auth key (.p8).
2. In the Firebase console, add an iOS app with bundle ID `org.musaddiqeen`,
   upload the APNs key under Cloud Messaging, and download
   `GoogleService-Info.plist` to `ios/App/App/` (it is git-ignored, like
   `google-services.json`).
3. Set your signing team in Xcode. Push needs a real device; the simulator
   build runs without the plist and simply skips Firebase.

Pull requests that touch `ios/` build the simulator app in CI.

## Quran audio duration index

Run `npm run quran:audio-index` to download each listed reciter's ayah audio to
the ignored `.cache/quran-audio/` directory and generate
`public/quran-audio-durations.json`. The app continues to stream audio; the
audio cache is never bundled. The generated JSON is checked in so production
builds have exact surah durations. For a fresh index, the script starts with
the last successful bitrate when available; otherwise it tries the standard
MPEG bitrate ladder from 448 down to 8 kbps. It retries transient downloads
and falls back when a bitrate is unavailable or serves invalid audio.

## Islamic dates

The dashboard requests Hijri dates from the public AlAdhan calendar API. A
saved country of India, Pakistan, Bangladesh, or Afghanistan uses the date one
day before Saudi Arabia; other countries and accounts without a country use
the Saudi date.

## Supabase schema updates

Deploy the pending migrations under `supabase/migrations/` before releasing the
account onboarding, gender-separated feeds, and social engagement features.
They add account profile fields and policies, plus follows, views, shares, and
reply-capable comments.

## Account deletion media cleanup

Set the `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
`CLOUDINARY_API_SECRET` Supabase Edge Function secrets before deploying
`delete-account`. These server-side credentials let the function remove the
user's Cloudinary post media and profile avatar before deleting their Supabase
account and associated rows. Do not expose the API key or secret as `VITE_`
variables.
