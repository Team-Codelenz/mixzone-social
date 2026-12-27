export const BUCKET = "social-public";

export interface ImageHost {
  upload(path: string, bytes: Uint8Array): Promise<string>;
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
      body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true, allowed_mime_types: ["image/jpeg"] }),
    });
    const text = await res.text();
    if (!res.ok && !/already exists|Duplicate/i.test(text)) throw new Error(`bucket ${res.status}: ${text}`);
    ensured = true;
  }

  return {
    async upload(path, bytes) {
      await ensureBucket();
      const res = await fetcher(`${base}/storage/v1/object/${BUCKET}/${path}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "image/jpeg", "x-upsert": "true" },
        body: new Blob([bytes as BlobPart], { type: "image/jpeg" }),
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
