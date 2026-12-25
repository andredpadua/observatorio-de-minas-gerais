/* Observatório da Política Mineira: service worker do app de tela inicial.
   Rede primeiro: sempre busca a versão nova do site (atualizada todo dia às 6h41).
   A cópia guardada só aparece quando o celular está sem internet. */
const CACHE = "observatorio-v1";
const BASICO = ["./", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASICO)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);
  /* Só cuida das páginas e arquivos do próprio site; fotos, vídeos, fontes e contador passam direto. */
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  const pagina = req.mode === "navigate";
  /* A cópia da página inicial é guardada como "./"; as páginas próprias das notícias, cada uma no seu endereço. */
  const inicio = pagina && !url.pathname.includes("/noticias/");
  e.respondWith(
    fetch(pagina ? new Request(req, { cache: "no-cache" }) : req)
      .then(res => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then(c => c.put(inicio ? "./" : req, copia));
        }
        return res;
      })
      .catch(() => caches.match(inicio ? "./" : req).then(r => r || caches.match("./")))
  );
});
