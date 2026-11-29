# Cloudinary setup

Create these four upload presets in the Cloudinary console. Each preset must be
**signed** (`unsigned = false`) and set the delivery type to **authenticated**.

| Preset | Resource type | Allowed formats | Tag |
| --- | --- | --- | --- |
| `ses_image_female` | Image | `jpg,jpeg,png,webp` | `gender_female` |
| `ses_image_male` | Image | `jpg,jpeg,png,webp` | `gender_male` |
| `ses_video_female` | Video | `mp4,mov,webm` | `gender_female` |
| `ses_video_male` | Video | `mp4,mov,webm` | `gender_male` |

Set these options on all four presets:

- `overwrite`: `false`
- `use_filename`: `false`
- `unique_filename`: `true`

Set the following server-side Supabase secrets. Do not expose the API secret to
the app:

- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

The `cloudinary-sign-upload` function creates a signed request for an approved
member and the matching gender-specific preset. The client submits the returned
`timestamp`, `upload_preset`, `folder`, and `type` together with the selected
file and `api_key`. The `delete-post-media` function removes authenticated
assets owned by the caller.
