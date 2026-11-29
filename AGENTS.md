PROJECT: SES is a community app: Quran reader with audio (ayah audio streamed from a CDN, per-surah duration index), Naql/Nuqool texts of Imam Mahdi A.S (55 entries), timeline, murshid lineages, a same-gender social feed with posts and reels, daily naql push reminders, Islamic date by country, English and Urdu with RTL.


STACK: React Native with Expo (Expo Router, TypeScript), Android first, iOS later via EAS. Supabase backend (a NEW project, schema in supabase/migrations, edge functions in supabase/functions). Cloudinary for media.


RULES: legacy/ is the old Vite/Capacitor app and is read-only reference. Never edit it and never import from it; port code into the new app. No DOM, no CSS files, no shadcn/Radix. Use React Native components and StyleSheet. All user-facing strings go through i18n with both en and ur keys. Never put the Supabase service role key or any secret in the client; client env vars are limited to EXPO_PUBLIC_ URL and anon key. Never log photo data, signed URLs or storage paths. Work in small commits. State clearly what you could not test.


MEMBERSHIP MODEL: gender-separated community. profiles.onboarding_gender is 'female' or 'male'. Users only see content from approved members of their own gender. profiles.verification_status is one of unsubmitted, pending, approved, rejected, banned. Users submit an in-app camera photo of themselves holding paper with their name plus a server-issued code. Admins of the same gender review it (men review men, women review women). The photo is deleted after the decision. Only reports and bans exist as other moderation tools; there is no vouching, phone verification or volunteer review.

- Never run git reset, git clean, git checkout -- ., git rebase, git push --force, or delete branches. Only add commits.