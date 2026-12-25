// Firebase yerine geçen yerel veritabanı: tüm kayıtlar bu tarayıcının localStorage alanında tutulur.
const PRE = "gitarDB:", subs = new Set(), user = { email: "" };
const read = c => { try { return JSON.parse(localStorage.getItem(PRE + c)) || {}; } catch { return {}; } };
function write(c, all) {
  try { localStorage.setItem(PRE + c, JSON.stringify(all)); }
  catch { throw new Error("Tarayıcı depolama alanı dolu. Yedek alıp bazı kayıtları silin."); }
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export const initializeApp = () => ({});
export const getFirestore = () => ({});
export const getAuth = () => ({ currentUser: user });
export const onAuthStateChanged = (auth, cb) => { setTimeout(() => cb(user)); return () => {}; };
export const collection = (db, col) => ({ col });
export const doc = (a, col, id) => a.col ? { col: a.col, id: newId() } : { col, id };

const docSnap = (id, d) => ({ id, exists: () => d !== undefined, data: () => d });
function colSnap(all, changes = []) {
  const docs = Object.keys(all).map(id => docSnap(id, all[id]));
  return { docs, forEach: f => docs.forEach(f), docChanges: () => changes };
}
export const getDocs = async ref => colSnap(read(ref.col));

function emit(s) {
  const all = read(s.ref.col);
  if (s.ref.id !== undefined) {
    const str = JSON.stringify(all[s.ref.id]) || "";
    if (str !== s.last) { s.last = str; s.cb(docSnap(s.ref.id, all[s.ref.id])); }
    return;
  }
  const now = new Map(Object.keys(all).map(id => [id, JSON.stringify(all[id])])), changes = [];
  now.forEach((str, id) => {
    const old = s.last?.get(id);
    if (old !== str) changes.push({ type: old === undefined ? "added" : "modified", doc: docSnap(id, all[id]) });
  });
  s.last?.forEach((str, id) => { if (!now.has(id)) changes.push({ type: "removed", doc: docSnap(id, JSON.parse(str)) }); });
  if (s.last && !changes.length) return;
  s.last = now;
  s.cb(colSnap(all, changes));
}
const notify = col => setTimeout(() => subs.forEach(s => { if (s.ref.col === col) emit(s); }));
export function onSnapshot(ref, cb) {
  const s = { ref, cb };
  subs.add(s);
  setTimeout(() => subs.has(s) && emit(s));
  return () => subs.delete(s);
}
// başka sekmede yapılan değişiklikler de anında görünsün
addEventListener("storage", e => { if (e.key?.startsWith(PRE)) notify(e.key.slice(PRE.length)); });

function apply(ops) {
  const cols = {};
  for (const [ref, data, opt] of ops) {
    const all = cols[ref.col] ||= read(ref.col);
    if (data === null) delete all[ref.id];
    else all[ref.id] = opt?.merge ? { ...all[ref.id], ...data } : data;
  }
  for (const c in cols) { write(c, cols[c]); notify(c); }
}
export const setDoc = async (ref, data, opt) => apply([[ref, data, opt]]);
export const deleteDoc = async ref => apply([[ref, null]]);
export function writeBatch() {
  const ops = [];
  return { set: (r, d, o) => ops.push([r, d, o]), delete: r => ops.push([r, null]), commit: async () => apply(ops) };
}
