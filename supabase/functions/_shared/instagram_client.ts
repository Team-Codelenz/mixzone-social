export type IgFormat = "feed" | "carousel" | "story" | "reel";

export interface InstagramPublisher {
  publish(format: IgFormat, imageUrls: string[], caption: string, audioId?: string, coverUrl?: string, trial?: boolean): Promise<string>;
}

export interface MetaConfig {
  accessToken: string;
  igUserId: string;
  graphVersion: string;
}

export function instagramPublisher(
  cfg: MetaConfig,
  fetcher: typeof fetch = fetch,
  wait = (ms: number) => new Promise((r) => setTimeout(r, ms)),
): InstagramPublisher {
  const base = `https://graph.facebook.com/${cfg.graphVersion}`;

  async function post(path: string, params: Record<string, string>): Promise<{ id: string }> {
    const body = new URLSearchParams({ ...params, access_token: cfg.accessToken });
    const res = await fetcher(`${base}/${path}`, { method: "POST", body });
    if (!res.ok) throw new Error(`Instagram ${res.status}: ${await res.text()}`);
    return await res.json();
  }

  async function ready(containerId: string, tries = 10, pause = 3000): Promise<void> {
    for (let i = 0; i < tries; i++) {
      const url = new URL(`${base}/${containerId}`);
      url.searchParams.set("fields", "status_code");
      url.searchParams.set("access_token", cfg.accessToken);
      const res = await fetcher(url);
      if (!res.ok) throw new Error(`Instagram ${res.status}: ${await res.text()}`);
      const { status_code } = await res.json() as { status_code?: string };
      if (status_code === "FINISHED" || status_code === undefined) return;
      if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`Instagram container ${status_code}`);
      await wait(pause);
    }
    throw new Error("Instagram container not ready");
  }

  return {
    async publish(format, imageUrls, caption, audioId, coverUrl, trial) {
      if (imageUrls.length === 0) throw new Error("no image");
      let containerId: string;
      if (format === "carousel") {
        const children: string[] = [];
        for (const image_url of imageUrls) {
          children.push((await post(`${cfg.igUserId}/media`, { image_url, is_carousel_item: "true" })).id);
        }
        for (const child of children) await ready(child);
        containerId = (await post(`${cfg.igUserId}/media`, { media_type: "CAROUSEL", children: children.join(","), caption })).id;
      } else if (format === "reel") {
        const audio: Record<string, string> = audioId ? { audio_configuration: JSON.stringify({ audio_id: audioId, audio_volume: 100, video_volume: 1 }) } : {};
        containerId = (await post(`${cfg.igUserId}/media`, { media_type: "REELS", video_url: imageUrls[0], caption, share_to_feed: "true", ...audio, ...(coverUrl ? { cover_url: coverUrl } : {}), ...(trial ? { trial_params: JSON.stringify({ graduation_strategy: "SS_PERFORMANCE" }) } : {}) })).id;
        await ready(containerId, 60, 5000);
      } else if (format === "story") {
        containerId = (await post(`${cfg.igUserId}/media`, { image_url: imageUrls[0], media_type: "STORIES" })).id;
      } else {
        containerId = (await post(`${cfg.igUserId}/media`, { image_url: imageUrls[0], caption })).id;
      }
      await ready(containerId);
      return (await post(`${cfg.igUserId}/media_publish`, { creation_id: containerId })).id;
    },
  };
}

export function mockInstagramPublisher(log: string[] = []): InstagramPublisher {
  let n = 0;
  return {
    publish(format, imageUrls, caption, audioId, coverUrl) {
      log.push(`publish ${JSON.stringify({ format, imageUrls, caption: caption.slice(0, 40), audioId, coverUrl })}`);
      return Promise.resolve(`ig-${++n}`);
    },
  };
}
