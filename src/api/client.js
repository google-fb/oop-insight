import { offline, localQuery } from "../local";
import { geminiHeaders } from "../settings";
export async function api(path, body, signal) {
  if (offline.value) return localQuery(path, body, signal);
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          signal,
          headers: {
            "Content-Type": "application/json",
            ...geminiHeaders(),
          },
          body: JSON.stringify(body),
        }
      : { signal },
  );
  const json = await res.json();
  if (!res.ok)
    throw Error(
      typeof json.detail === "string" ? json.detail : "請確認輸入內容",
    );
  return json;
}
