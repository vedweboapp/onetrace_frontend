let pending;
function database() {
  return (pending ??= new Promise((resolve, reject) => {
    const r = indexedDB.open("weboapp-mail-studio", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("templates", { keyPath: "id" });
    r.onerror = () => reject(r.error);
    r.onsuccess = () => resolve(r.result);
  }));
}
async function access(mode, callback) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("templates", mode),
      req = callback(tx.objectStore("templates"));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export const all = () => access("readonly", (s) => s.getAll());
export const save = (d) => access("readwrite", (s) => s.put(d));
export const remove = (id) => access("readwrite", (s) => s.delete(id));
