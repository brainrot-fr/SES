export type MediaResourceType = "image" | "video";

export type MediaFile = {
  uri: string;
  name?: string | null;
  fileName?: string | null;
  type?: string | null;
  mimeType?: string | null;
  size?: number | null;
  fileSize?: number | null;
};

export type UploadedMedia = {
  publicId: string;
  resourceType: MediaResourceType;
  format: string;
  width: number;
  height: number;
  bytes: number;
  version: number;
  secureUrl: string;
};

export type PostMediaVariant =
  | "image_full"
  | "image_thumb"
  | "video"
  | "video_poster";
export type AvatarMediaVariant = "avatar";

export type SignedMediaItem =
  | { kind: "post"; id: string; variant: PostMediaVariant }
  | { kind: "avatar"; userId: string; variant: AvatarMediaVariant };

export type SignedMediaUrls = Record<string, string>;
