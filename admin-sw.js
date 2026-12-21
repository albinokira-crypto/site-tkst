// Service worker leve exclusivo da Area do Mestre (/admin).
// Mantem sempre requisicoes em rede direta (sem cachear tokens nem dados antigos),
// atendendo aos requisitos de instalacao como app/atalho no PC e celular.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});
