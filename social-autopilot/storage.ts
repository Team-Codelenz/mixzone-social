export const BUCKET = "social-public";
export const MIME_TYPES = ["image/jpeg", "video/mp4"];

export interface ImageHost {
  upload(path: string, bytes: Uint8Array, type?: string): Promise<string>;
}

export function supabaseHost(url: string, serviceKey: string, fetcher: typeof fetch = fetch): ImageHost {
  const base = url.replace(/\/$/, "");
  const headers: Record<string, string> = serviceKey.startsWith("sb_")
    ? { apikey: serviceKey }
    : { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey };
  let ensured = false;

  async function ensureBucket() {
    if (ensured) return;
    const res = await fetcher(`${base}/storage/v1/bucket`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true, allowed_mime_types: MIME_TYPES }),
    });
    const text = await res.text();
    if (!res.ok && !/already exists|Duplicate/i.test(text)) throw new Error(`bucket ${res.status}: ${text}`);
    if (!res.ok) {
      const upd = await fetcher(`${base}/storage/v1/bucket/${BUCKET}`, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ public: true, allowed_mime_types: MIME_TYPES }),
      });
      if (!upd.ok) throw new Error(`bucket update ${upd.status}: ${await upd.text()}`);
    }
    ensured = true;
  }

  return {
    async upload(path, bytes, type = "image/jpeg") {
      await ensureBucket();
      const res = await fetcher(`${base}/storage/v1/object/${BUCKET}/${path}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": type, "x-upsert": "true" },
        body: new Blob([bytes as BlobPart], { type }),
      });
      if (!res.ok) throw new Error(`upload ${res.status}: ${await res.text()}`);
      return `${base}/storage/v1/object/public/${BUCKET}/${path}`;
    },
  };
}

export function localHost(dir: string): ImageHost {
  return {
    async upload(path, bytes) {
      const file = `${dir}/${path}`;
      await Deno.mkdir(file.slice(0, file.lastIndexOf("/")), { recursive: true });
      await Deno.writeFile(file, bytes);
      return file;
    },
  };
}
