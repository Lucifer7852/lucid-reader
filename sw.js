/* Lucid Reader offline support.
   The app is one page. This keeps a copy of it on the device so it opens with no connection.
   When there is a connection the fresh page is used and the copy is updated, so a new version
   shows up on the next open without any extra step. Books, notes and keys are not handled here. */
const CACHE = "lucid-reader-v1";
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.add(new Request("./", {cache: "reload"}))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
function timeout(ms){ return new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)); }
/* the app page: try the network briefly, fall back to the saved copy */
async function pageFirstFromNetwork(req){
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([fetch(req, {cache: "no-cache"}), timeout(4000)]);
    if (res && res.ok) cache.put("./", res.clone());
    if (res && res.ok) return res;
    throw new Error("bad response");
  } catch (err) {
    const hit = await cache.match("./");
    if (hit) return hit;
    throw err;
  }
}
/* the EPUB and PDF helper libraries never change at a given address: keep them once fetched */
async function libraryFromCache(req){
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin){
    const scope = new URL(self.registration.scope).pathname;
    if (req.mode === "navigate" || url.pathname === scope || url.pathname === scope + "index.html") e.respondWith(pageFirstFromNetwork(req));
    return;
  }
  if (url.hostname === "cdnjs.cloudflare.com") e.respondWith(libraryFromCache(req));
});
