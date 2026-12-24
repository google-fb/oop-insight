function parseCsv(text, name, columns, accept) {
  let row = [],
    quoted = false,
    field = "",
    indices;
  for (let j = 0; j <= text.length; j++) {
    const c = text[j] ?? "\n";
    if (c === '"') {
      if (quoted && text[j + 1] === '"') {
        field += '"';
        j++;
      } else if (quoted || !field) quoted = !quoted;
      else field += c;
    } else if (!quoted && (c === ";" || c === "\n")) {
      row.push(field.endsWith("\r") ? field.slice(0, -1) : field);
      field = "";
      if (c === "\n") {
        if (!indices)
          indices = columns.split(" ").map((k) => {
            const index = row.indexOf(k);
            if (index < 0) throw Error(name + ".csv 缺少 " + k);
            return index;
          });
        else if (row.length > 1)
          accept(...indices.map((idx) => row[idx] ?? ""));
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw Error(name + ".csv 引號不完整。");
}

// Read only explicitly named CSV entries. No filesystem extraction.
export async function archive(file) {
  if (Array.isArray(file)) {
    const entries = new Map();
    let total = 0;
    for (const f of file) {
      const name = (f.name || "").split(/[\\/]/).pop();
      if (!name.toLowerCase().endsWith(".csv")) continue;
      if (entries.has(name.toLowerCase()))
        throw Error("有重複 CSV，請只匯入一套資料。");
      total += f.size || 0;
      if (total > 320 * 1024 * 1024) throw Error("CSV 總大小超過 320 MiB。");
      entries.set(name.toLowerCase(), f);
    }
    return async function rows(name, columns, accept) {
      const f = entries.get(name.toLowerCase() + ".csv");
      if (!f) throw Error("缺少 " + name + ".csv");
      const decoder = new TextDecoder(name === "chapter" ? "big5" : "utf-8");
      const text = decoder.decode(await f.arrayBuffer());
      parseCsv(text, name, columns, accept);
    };
  }
  if (file.size > 80 * 1024 * 1024) throw Error("ZIP 超過 80 MiB。");
  const bytes = new Uint8Array(await file.arrayBuffer()),
    view = new DataView(bytes.buffer);
  const u = (i) => view.getUint32(i, true),
    w = (i) => view.getUint16(i, true);
  let i = bytes.length - 22;
  while (i >= 0 && i >= bytes.length - 65557 && u(i) !== 0x06054b50) i--;
  if (i < 0 || u(i) !== 0x06054b50 || w(i + 10) > 500)
    throw Error("請選擇標準 ZIP，最多 500 個檔案。");
  const entries = new Map();
  let pos = u(i + 16),
    remaining = 320 * 1024 * 1024;
  for (let n = w(i + 10); n--;) {
    if (u(pos) !== 0x02014b50) throw Error("ZIP 目錄損壞。");
    const name = new TextDecoder()
      .decode(bytes.subarray(pos + 46, pos + 46 + w(pos + 28)))
      .split("/")
      .pop();
    if (entries.has(name) && name.endsWith(".csv"))
      throw Error("有重複 CSV，請只匯入一套資料。");
    entries.set(name, pos);
    pos += 46 + w(pos + 28) + w(pos + 30) + w(pos + 32);
  }
  return async function rows(name, columns, accept) {
    const p = entries.get(name + ".csv");
    if (p == null) throw Error("缺少 " + name + ".csv");
    const off = u(p + 42),
      size = u(p + 24),
      method = w(p + 10),
      start = off + 30 + w(off + 26) + w(off + 28);
    if (
      w(p + 8) & 1 ||
      ![0, 8].includes(method) ||
      size > remaining ||
      u(off) !== 0x04034b50
    )
      throw Error("壓縮格式不支援或解壓超過 320 MiB。");
    remaining -= size;
    let stream = file.slice(start, start + u(p + 20)).stream();
    if (method === 8)
      stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
    const decoder = new TextDecoder(name === "chapter" ? "big5" : "utf-8");
    let text = "",
      len = 0;
    const reader = stream.getReader();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      len += value.length;
      if (len > size) throw Error("解壓長度錯誤。");
      text += decoder.decode(value, { stream: true });
    }
    if (len !== size) throw Error("資料不完整。");
    text += decoder.decode();
    parseCsv(text, name, columns, accept);
  };
}
