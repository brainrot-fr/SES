import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import {
  clearSignedMediaUrlCache,
  deleteUploadedMedia,
  fetchSignedMediaUrls,
  signedMediaUrlCacheDurationMs,
  uploadMedia,
} from "./mediaClient";
import type { SignedMediaItem } from "./types";
import { supabase } from "../supabase";

jest.mock("../supabase", () => ({
  supabase: {
    auth: {
      onAuthStateChange: jest.fn(),
    },
    functions: {
      invoke: jest.fn(async (functionName: string, options: { body: unknown }) => {
        const response = await fetch(`https://test.invalid/functions/v1/${functionName}`, {
          method: "POST",
          body: JSON.stringify(options.body),
        });
        const data = await response.json();
        return response.ok
          ? { data, error: null }
          : {
              data: null,
              error: Object.assign(new Error("Function request failed"), {
                context: { status: response.status },
              }),
            };
      }),
    },
  },
}));

const invoke = supabase.functions.invoke as jest.Mock;
const mediaItems: SignedMediaItem[] = [
  { kind: "post", id: "post-1", variant: "image_full" },
  { kind: "post", id: "post-2", variant: "image_thumb" },
];

class MockXMLHttpRequest {
  upload = { onprogress: null as ((event: ProgressEvent) => void) | null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  status = 0;
  responseText = "";
  open = jest.fn();
  send = jest.fn();
  abort = jest.fn(() => this.onabort?.());

  respond(status: number, body: unknown) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload?.();
  }
}

const xhrRequests: MockXMLHttpRequest[] = [];

function installMockXhr() {
  xhrRequests.length = 0;
  globalThis.XMLHttpRequest = class extends MockXMLHttpRequest {
    constructor() {
      super();
      xhrRequests.push(this);
    }
  } as unknown as typeof XMLHttpRequest;
}

function cloudinaryUploadResponse() {
  return {
    public_id: "female/user/media",
    resource_type: "image",
    format: "jpg",
    width: 640,
    height: 480,
    bytes: 1200,
    version: 123,
    secure_url: "https://res.cloudinary.com/test/image/upload/asset.jpg",
  };
}

function mockFetch(
  handler: (url: string, init?: RequestInit) => { status?: number; body: unknown },
) {
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const result = handler(String(input), init);
    return {
      ok: (result.status ?? 200) >= 200 && (result.status ?? 200) < 300,
      status: result.status ?? 200,
      json: async () => result.body,
    } as Response;
  }) as typeof fetch;
}

describe("media client", () => {
  beforeEach(() => {
    clearSignedMediaUrlCache();
    invoke.mockClear();
    installMockXhr();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("rejects unsupported types and oversized files before requesting a signature", async () => {
    await expect(
      uploadMedia(
        { uri: "file:///tmp/file.txt", size: 12, type: "text/plain" },
        { resourceType: "image" },
      ),
    ).rejects.toThrow("Only images and videos are supported.");
    await expect(
      uploadMedia(
        { uri: "file:///tmp/large.jpg", size: 10 * 1024 * 1024 + 1, type: "image/jpeg" },
        { resourceType: "image" },
      ),
    ).rejects.toThrow("Images must be 10 MB or smaller.");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("maps signing function rate limits to the friendly rate-limit message", async () => {
    mockFetch(() => ({ status: 429, body: { error: "Rate limited" } }));
    await expect(
      uploadMedia(
        { uri: "file:///tmp/photo.jpg", size: 100, type: "image/jpeg" },
        { resourceType: "image" },
      ),
    ).rejects.toThrow("Too many media requests.");
    expect(xhrRequests).toHaveLength(0);
  });

  it("uploads the selected resource type and returns normalized Cloudinary metadata", async () => {
    mockFetch(() => ({
      body: {
        cloudName: "test-cloud",
        apiKey: "test-key",
        timestamp: 123,
        signature: "signed-value",
        uploadPreset: "preset",
        folder: "female/user",
        type: "authenticated",
        resourceType: "image",
      },
    }));
    const resultPromise = uploadMedia(
      { uri: "file:///tmp/photo.jpg", size: 100, type: "image/jpeg" },
      { resourceType: "image" },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(xhrRequests).toHaveLength(1);
    expect(xhrRequests[0].open).toHaveBeenCalledWith(
      "POST",
      "https://api.cloudinary.com/v1_1/test-cloud/image/upload",
    );
    xhrRequests[0].respond(200, cloudinaryUploadResponse());
    await expect(resultPromise).resolves.toEqual({
      publicId: "female/user/media",
      resourceType: "image",
      format: "jpg",
      width: 640,
      height: 480,
      bytes: 1200,
      version: 123,
      secureUrl: "https://res.cloudinary.com/test/image/upload/asset.jpg",
    });
  });

  it("requests delivery URLs in batches and deduplicates items", async () => {
    mockFetch((_url, init) => {
      const body = JSON.parse(String(init?.body)) as { items: SignedMediaItem[] };
      return {
        body: {
          urls: Object.fromEntries(
            body.items.map((item) => [
              item.kind === "post"
                ? `post:${item.id}:${item.variant}`
                : `avatar:${item.userId}:${item.variant}`,
              `https://signed/${item.kind === "post" ? item.id : item.userId}`,
            ]),
          ),
        },
      };
    });
    const result = await fetchSignedMediaUrls([...mediaItems, mediaItems[0]]);
    expect(result).toEqual({
      "post:post-1:image_full": "https://signed/post-1",
      "post:post-2:image_thumb": "https://signed/post-2",
    });
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(
      JSON.parse(String(jest.mocked(globalThis.fetch).mock.calls[0][1]?.body)),
    ).toEqual({
      items: mediaItems,
    });
  });

  it("splits delivery requests at the edge function's 30-item limit", async () => {
    const items: SignedMediaItem[] = Array.from({ length: 31 }, (_, index) => ({
      kind: "post",
      id: `post-${index}`,
      variant: "image_thumb",
    }));
    mockFetch((_url, init) => {
      const body = JSON.parse(String(init?.body)) as { items: SignedMediaItem[] };
      return {
        body: {
          urls: Object.fromEntries(
            body.items.map((item) => {
              const id = item.kind === "post" ? item.id : item.userId;
              const key = `${item.kind}:${id}:${item.variant}`;
              return [key, `https://signed/${id}`];
            }),
          ),
        },
      };
    });

    const result = await fetchSignedMediaUrls(items);
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(Object.keys(result)).toHaveLength(31);
    expect(
      JSON.parse(String(jest.mocked(globalThis.fetch).mock.calls[0][1]?.body)).items,
    ).toHaveLength(30);
    expect(
      JSON.parse(String(jest.mocked(globalThis.fetch).mock.calls[1][1]?.body)).items,
    ).toHaveLength(1);
  });

  it("deduplicates concurrent delivery requests and caches URLs for 30 minutes", async () => {
    jest.useFakeTimers();
    mockFetch((_url, init) => {
      const body = JSON.parse(String(init?.body)) as { items: SignedMediaItem[] };
      return {
        body: {
          urls: Object.fromEntries(
            body.items.map((item) => {
              const id = item.kind === "post" ? item.id : item.userId;
              return [`${item.kind}:${id}:${item.variant}`, `https://signed/${id}`];
            }),
          ),
        },
      };
    });
    const [first, concurrent] = await Promise.all([
      fetchSignedMediaUrls([mediaItems[0]]),
      fetchSignedMediaUrls([mediaItems[0]]),
    ]);
    expect(first).toEqual(concurrent);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(signedMediaUrlCacheDurationMs).toBe(30 * 60 * 1000);
    await fetchSignedMediaUrls([mediaItems[0]]);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(signedMediaUrlCacheDurationMs + 1);
    await fetchSignedMediaUrls([mediaItems[0]]);
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it("calls the media deletion function with the uploaded public ID", async () => {
    mockFetch(() => ({ body: { deleted: true } }));
    await deleteUploadedMedia({
      publicId: "female/user/media",
      resourceType: "image",
    });
    expect(invoke).toHaveBeenCalledWith("delete-post-media", {
      body: { publicId: "female/user/media", resourceType: "image" },
    });
  });
});
