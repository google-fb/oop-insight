const DB_NAME = "oop-insight-db";
const DB_VERSION = 2;
const STORE_NAME = "datasets";
const PROJECTS_STORE = "projects";
const CURRENT_KEY = "current";
const CANVAS_KEY = "last_canvas";

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("此瀏覽器環境不支援 IndexedDB"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        db.createObjectStore(PROJECTS_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("無法開啟 IndexedDB"));
  });
}

export async function saveDataset(record) {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record, CURRENT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("寫入 IndexedDB 失敗"));
      tx.onabort = () => reject(tx.error || new Error("寫入 IndexedDB 中止"));
    });
  } finally {
    db.close();
  }
}

export async function loadDataset() {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(CURRENT_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error("讀取 IndexedDB 失敗"));
    });
  } finally {
    db.close();
  }
}

export async function hasSavedDataset() {
  try {
    const db = await openDb();
    try {
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).getKey(CURRENT_KEY);
        req.onsuccess = () => resolve(req.result !== undefined);
        req.onerror = () => resolve(false);
      });
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

export async function clearDataset() {
  try {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(CURRENT_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("清除 IndexedDB 失敗"));
      });
    } finally {
      db.close();
    }
  } catch {
    // ignore cleanup errors in restricted browsing contexts
  }
}

export async function listProjects() {
  try {
    const db = await openDb();
    try {
      const rows = await new Promise((resolve, reject) => {
        const tx = db.transaction(PROJECTS_STORE, "readonly");
        const req = tx.objectStore(PROJECTS_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error || new Error("讀取專案列表失敗"));
      });
      return rows.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function saveProject(project) {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE, "readwrite");
      tx.objectStore(PROJECTS_STORE).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("儲存專案失敗"));
      tx.onabort = () => reject(tx.error || new Error("儲存專案中止"));
    });
  } finally {
    db.close();
  }
}

export async function deleteProject(id) {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE, "readwrite");
      tx.objectStore(PROJECTS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("刪除專案失敗"));
    });
  } finally {
    db.close();
  }
}

export async function saveActiveCanvas(snapshot) {
  try {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(snapshot, CANVAS_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("儲存畫布快照失敗"));
      });
    } finally {
      db.close();
    }
  } catch {
    // ignore storage errors
  }
}

export async function loadActiveCanvas() {
  try {
    const db = await openDb();
    try {
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(CANVAS_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}
