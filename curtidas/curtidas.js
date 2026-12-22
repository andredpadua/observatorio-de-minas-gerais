/* Joinha "Curtir" em cada notícia e informação, ao lado do botão de compartilhar. Cada toque manda um registro sem nome a um formulário do Google;
   a planilha publica só código e total. O aparelho lembra o que já curtiu. Mesmo arquivo nos dois sites; data-site diz qual é. */
(() => {
 const {site} = document.currentScript.dataset;
 const FORM = "https://docs.google.com/forms/d/e/1FAIpQLSdVkHEM5ADjzYa7zXNGBmoWhw-G5f2P1xGSuN29PIraowzDXA/formResponse", CAMPOS = {codigo: "entry.1365512592", titulo: "entry.1997244933", voto: "entry.1326552021"};
 const LISTA = "https://docs.google.com/spreadsheets/d/e/2PACX-1vT9M_h0xobA0EVowbAjkg6VT7d3TUOaKjrOaR7MNiB0y83w0EBMk4p1rSJuLilcCQrxqn6zDgL5wbCw/pub?gid=1782460837&single=true&output=csv";
 const JOINHA = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5h4V21H3zM7 11l4-8c1.7 0 2.7 1.2 2.4 2.9L12.8 9H19a2 2 0 0 1 2 2.4l-1.5 7.9A2 2 0 0 1 17.5 21H7"/></svg>`;
 const GUARDA = "curtidas-" + site, ESPERA = 15 * 60e3; /* a planilha publicada leva alguns minutos para somar */
 let total = new Map(), meus = {};
 try { meus = JSON.parse(localStorage.getItem(GUARDA)) || {}; } catch {}
 const salvar = () => { try { localStorage.setItem(GUARDA, JSON.stringify(meus)); } catch {} };
 const resumo = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
 /* a mesma notícia tem um total só, em qualquer aba; "Últimas" usa o endereço da matéria, como as notícias */
 const chave = x => { let c = x.cod || "n" + resumo(x.fonte); if (c === "topo" && x.aba !== "tempo") c += "-" + resumo(x.titulo); /* a manchete muda todo dia: cada uma tem a sua conta */ return `${site}/${/^n[0-9a-z]+$/.test(c) ? "" : x.aba + "/"}${c}`; };
 const curti = k => !!meus[k]?.sim;
 function quantas(k) {
  const m = meus[k], n = total.get(k) || 0;
  return Math.max(m && Date.now() - m.em < ESPERA ? m.base + (m.sim ? 1 : 0) : n, curti(k) ? 1 : 0);
 }
 function pintar(b) {
  const n = quantas(b._k), sim = curti(b._k); b.setAttribute("aria-pressed", sim);
  if (n) b.dataset.n = n.toLocaleString("pt-BR"); else delete b.dataset.n;
  b.setAttribute("aria-label", `Curtir: ${b._x.titulo.slice(0, 120)}${n ? `. ${n} ${n === 1 ? "curtida" : "curtidas"}` : ""}`);
 }
 const pintarTodos = k => { for (const b of document.querySelectorAll(".ct-bt")) if (!k || b._k === k) pintar(b); };

 function botoes() {
  for (const s of document.querySelectorAll(".cc-bt:not(.cm-bt):not(.ct-bt)")) {
   const x = s._item; if (s._ct?.isConnected || !x || !(x.cod || x.fonte) || x.aba === "comentarios") continue;
   const largo = s.matches(".largo"); let g = s.parentElement;
   if (largo && !g.matches(".cc-acoes") && x.aba !== "tempo") continue; /* espera o botão de comentar montar a linha */
   if (!g.matches(".cc-acoes, .ct-par")) { g = document.createElement(largo ? "div" : "span"); g.className = largo ? "cc-acoes" : "ct-par"; s.replaceWith(g); g.append(s); }
   const b = document.createElement("button"); b.type = "button"; b.className = "cc-bt ct-bt" + (largo ? " largo" : ""); if (!largo) b.title = "Curtir";
   b.innerHTML = JOINHA + (largo ? "<span>Curtir</span>" : ""); b._x = x; b._k = chave(x); s._ct = b; g.prepend(b); pintar(b);
  }
 }

 /* ---------- enviar: junta toques seguidos e manda só o resultado ---------- */
 const fila = new Map();
 async function enviar(k) {
  const f = fila.get(k); if (!f) return; clearTimeout(f.t); fila.delete(k);
  const sim = curti(k); if (sim === f.antes) return;
  try { await fetch(FORM, {method: "POST", mode: "no-cors", credentials: "omit", keepalive: true, body: new URLSearchParams({[CAMPOS.codigo]: k, [CAMPOS.titulo]: f.titulo.slice(0, 200), [CAMPOS.voto]: sim ? "curtir" : "descurtir"})}); }
  catch { if (fila.has(k)) return; if (f.velho) meus[k] = f.velho; else delete meus[k]; salvar(); pintarTodos(k); avisar("A curtida não foi enviada. Confira a internet e tente de novo."); }
 }
 let av, some;
 function avisar(t) {
  if (!av) { av = document.createElement("div"); av.className = "ct-aviso"; av.setAttribute("role", "status"); document.body.append(av); }
  av.textContent = t; av.hidden = false; clearTimeout(some); some = setTimeout(() => { av.hidden = true; }, 5000);
 }
 document.addEventListener("click", ev => {
  const b = ev.target.closest(".ct-bt"); if (!b) return; ev.preventDefault(); ev.stopPropagation(); /* há botão dentro do link do vídeo */
  const k = b._k, m = meus[k], sim = !curti(k), f = fila.get(k) || {antes: !sim, velho: m && {...m}, titulo: b._x.titulo};
  meus[k] = {sim, em: Date.now(), base: Math.max(0, quantas(k) - (sim ? 0 : 1))}; salvar(); pintarTodos(k);
  clearTimeout(f.t); f.t = setTimeout(enviar, 1200, k); fila.set(k, f);
 }, true);
 addEventListener("pagehide", () => { for (const k of [...fila.keys()]) enviar(k); });

 async function carregar() {
  try {
   const r = await fetch(LISTA, {credentials: "omit"}); if (!r.ok) return;
   for (const l of (await r.text()).split(/\r?\n/)) { const [k, n] = l.replace(/"/g, "").split(","); if (k?.startsWith(site + "/") && +n > 0) total.set(k, +n); }
   pintarTodos();
  } catch {} /* sem a lista, o botão continua valendo, só não mostra o total */
 }
 let vez; new MutationObserver(() => { clearTimeout(vez); vez = setTimeout(botoes, 120); }).observe(document.body, {childList: true, subtree: true});
 botoes(); carregar();
})();
