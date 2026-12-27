/* Botão "Compartilhar" em cada notícia e informação, e abertura do link compartilhado no ponto certo da página.
   No site que tem página própria por notícia (data-paginas aponta a lista título -> endereço), o botão da notícia manda essa página, e o das demais informações manda a página de noticias/topicos/, que leva a prévia dela (título, texto e imagem) e abre o item; sem lista, vale o link com #.
   O link tem a forma #aba/código. O código sai do endereço da fonte (notícias) ou do título (demais itens). Mesmo arquivo em todos os sites. */
(() => {
 const {site: SITE, paginas: LISTA} = document.currentScript.dataset, NOME = document.title.split(/ [·|–-] /)[0];
 const ICONE = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19v-3a7 7 0 0 1 7-7h9M15.5 4.5 20 9l-4.5 4.5"/></svg>`;
 const ALVOS = ".div .hero .wrap > div:first-child, .div .hero .fig, .div .fig ul.pautas[id] > li, .div h2.sec, .div article, .div .secr .desl > *, .div .items > div, .div .cols > div, .div .kpi, .div .vcard, .div ul.ag > li, .div .tl > li, .div ul.ult > li, .div tbody > tr";
 const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const texto = e => (e?.textContent || "").replace(/\s+/g, " ").trim();
 const corta = (s, n) => s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s;
 const resumo = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
 let paginas = {}, topicos = {}; if (LISTA) { const le = u => fetch(u).then(r => r.ok ? r.json() : {}).catch(() => ({})); le(LISTA).then(p => { paginas = p; }); le(LISTA.replace(/[^/]+$/, "topicos/$&")).then(p => { topicos = p; }); }
 const codNoticia = u => "n" + resumo(u);

 /* título, código e lugar do botão de cada tipo de item; null = item sem botão */
 function ler(e) {
  const aba = e.closest(".div").id; if (aba === "lupa") return null; /* a Lupa põe os próprios botões, um por resultado e um para a pesquisa inteira (lupa.js) */
  if (e.matches(".hero .wrap > div:first-child")) { const h = texto(e.querySelector("h1")); return h ? {aba, titulo: aba === "tempo" ? "Previsão do tempo: agora, próximas horas e 7 dias" : h, cod: "topo", onde: e, largo: true} : null; }
  if (e.matches(".fig")) { const h = e.querySelector("h2"), t = texto(h); return h && {aba, titulo: `${t} (${texto(document.getElementById("t-" + aba))})`, cod: "f" + resumo(t), onde: h}; }
  if (e.matches("h2.sec")) { const t = texto(e); return t ? {aba, titulo: `${t} (${texto(document.getElementById("t-" + aba))})`, cod: "s" + resumo(t), onde: e} : null; }
  if (e.matches(".vcard")) { const t = texto(e.querySelector(".vt")); return {aba, titulo: t, cod: "v" + e.dataset.v, onde: e.querySelector(".vbody") || e}; }
  if (e.matches("article")) {
   const h = e.querySelector("h3"), l = h?.querySelector("a"); if (!h) return null;
   if (e.id) return {aba, titulo: e.matches(".perfil") ? `${texto(h)}: partido, função, projetos e votos` : texto(h), cod: e.id, onde: e, largo: true};
   const cod = l && !e.matches(".apura, .voto") ? codNoticia(l.getAttribute("href")) : "i" + resumo(texto(h));
   return {aba, titulo: texto(h), cod, noticia: !!l && !e.matches(".voto"), onde: e.querySelector(":scope > .txt") || e, largo: true};
  }
  if (e.matches(".secr .desl > *")) { /* quadros das secretarias; o primeiro é a descrição, que já tem os botões da secretaria */
   const d = e.closest("article"), t = texto(e.querySelector("h4, b")).replace(/ \(\d+\)$/, ""); if (!e.previousElementSibling || !t) return null;
   return {aba, titulo: `${t} (${texto(d.querySelector("h3"))})`, cod: "i" + resumo(d.id + t), onde: e};
  }
  if (e.closest("article")) return null;
  if (e.matches(".ult > li")) { const l = e.querySelector("a.tit"); return l && {titulo: texto(l.firstChild), fonte: l.href, onde: e}; }
  if (e.matches(".pautas > li")) { /* quadro do início ("agora"): a pessoa que recebe abre direto a aba do assunto */
   const t = texto(e), h = e.querySelector("a")?.getAttribute("href"); if (!t) return null;
   if (!h) { const s = document.createElement("span"); s.append(...e.childNodes); e.append(s); }
   return {aba, titulo: t, cod: "p" + resumo(t), destino: h && (h[0] === "#" ? SITE + h : h), onde: e};
  }
  const dono = e.closest("[id]").id;
  if (e.matches(".kpi")) { const r = texto(e.querySelector("span")); return {aba, titulo: `${texto(e.querySelector("b"))} ${r}`, cod: "i" + resumo(dono + r), onde: e}; }
  if (e.matches(".tl > li")) { const y = texto(e.querySelector(".y")), v = texto(e.querySelector(".v")), t = texto(e.lastElementChild); return {aba, titulo: corta(`${y}: ${v && t.startsWith(v) ? v + ". " + t.slice(v.length).trim() : t}`, 200), cod: "i" + resumo(dono + y), onde: e.lastElementChild}; }
  if (e.matches("li")) { const p = texto(e.querySelector("p")); return {aba, titulo: `${texto(e.querySelector(".d")?.firstChild)}: ${p}`, cod: "i" + resumo(dono + p), onde: e.lastElementChild}; }
  if (e.matches("tr")) { const t = texto(e.cells[0].querySelector("b") || e.cells[0]), s = texto(e.closest("section")?.querySelector("h2")); return {aba, titulo: s ? `${t} (${s})` : t, cod: "i" + resumo(dono + t), onde: e.lastElementChild}; }
  const h = e.querySelector("h3"); return h && {aba, titulo: texto(h), cod: "i" + resumo(dono + texto(h)), onde: e};
 }
 /* botão do início da página: compartilha o endereço do site, sem aba */
 for (const b of document.querySelectorAll(".cc-site")) b._item = {titulo: NOME, site: true};
 const itens = new WeakMap();
 function decorar() {
  for (const e of document.querySelectorAll(ALVOS)) {
   const ja = itens.get(e); if (ja?.bt.isConnected) continue; /* o texto pode ter sido trocado e levado o botão junto */
   delete e.dataset.cod; const x = ler(e); if (!x) continue; itens.set(e, x);
   if (x.cod && !e.id) { const base = x.cod; for (let n = 2; document.querySelector(`#${x.aba} [data-cod="${x.cod}"]`); n++) x.cod = base + "-" + n; }
   if (x.cod) e.dataset.cod = x.cod;
   const b = document.createElement("button"); b.type = "button"; b.className = "cc-bt" + (x.largo ? " largo" : "");
   b.innerHTML = ICONE + (x.largo ? "<span>Compartilhar</span>" : ""); b.setAttribute("aria-label", "Compartilhar: " + corta(x.titulo, 120)); if (!x.largo) b.title = "Compartilhar";
   b._item = x; x.bt = b; x.onde.append(b);
  }
 }

 /* ---------- enviar ---------- */
 let caixa;
 function abrirCaixa(t, u) {
  if (!caixa) {
   caixa = document.createElement("dialog"); caixa.className = "cc-caixa"; caixa.setAttribute("aria-labelledby", "cc-tit"); document.body.append(caixa);
   caixa.addEventListener("click", ev => { if (ev.target === caixa || ev.target.closest("[data-fecha]")) caixa.close(); });
  }
  const T = encodeURIComponent(t), U = encodeURIComponent(u), op = (h, n) => `<a href="${h}" target="_blank" rel="noopener">${n}</a>`;
  caixa.innerHTML = `<div><h2 id="cc-tit">Compartilhar</h2><p>${esc(t)}</p><div class="cc-op">${op(`https://wa.me/?text=${T}%0A${U}`, "WhatsApp")}${op(`https://t.me/share/url?url=${U}&text=${T}`, "Telegram")}${op(`https://twitter.com/intent/tweet?text=${T}&url=${U}`, "X")}<button type="button" data-copia>Copiar link</button></div><input type="text" readonly aria-label="Link para copiar" value="${esc(u)}"><button type="button" data-fecha>Fechar</button></div>`;
  const c = caixa.querySelector("[data-copia]"), i = caixa.querySelector("input");
  c.addEventListener("click", async () => {
   try { await navigator.clipboard.writeText(u); c.textContent = "Link copiado"; }
   catch { i.focus(); i.select(); c.textContent = document.execCommand("copy") ? "Link copiado" : "Copie o link abaixo"; }
  });
  caixa.showModal();
 }
 /* endereço que vai no compartilhamento */
 function endereco(x) {
  const T = SITE + "noticias/topicos/", pag = x.noticia && paginas[resumo(x.titulo)], item = x.aba + "/" + x.cod;
  if (x.site) return SITE;
  if (pag) return `${SITE}noticias/${pag}/`;
  if (x.noticia && x.destino) return x.destino; /* Lupa: notícia que tem página no site da cidade */
  if (x.fonte) { const g = topicos.ultimas && x.fonte.match(/^https:\/\/news\.google\.com\/rss\/articles\/([\w-]+)/); return g ? `${T}ultimas/#${g[1]}` : x.fonte; } /* o link do Google Notícias só mostra a marca do Google */
  if (topicos[item]) return `${T}${item}/`;
  if (x.destino) return x.destino;
  return topicos[x.aba] ? `${T}${x.aba}/${x.cod ? "#" + x.cod : ""}` : SITE + "#" + x.aba + (x.cod ? "/" + x.cod : "");
 }
 document.addEventListener("click", async ev => {
  const x = ev.target.closest(".cc-bt, #lp-comp")?._item; if (!x) return;
  ev.preventDefault(); ev.stopPropagation(); /* o botão do vídeo fica dentro do link do vídeo */
  const t = corta(x.titulo, 200) + (x.fonte ? ` · visto no ${NOME}` : ""), u = endereco(x);
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
   try { await navigator.share({text: t, url: u}); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  abrirCaixa(t, u);
 }, true);

 /* ---------- abrir um link compartilhado ---------- */
 let vez = 0, mexeu = false;
 for (const t of ["wheel", "touchstart", "keydown"]) addEventListener(t, () => { mexeu = true; }, {passive: true});
 const noArquivo = cod => { if (cod[0] !== "n" || typeof EDICOES === "undefined") return; for (const E of EDICOES) for (const L of E.itens ? [E.itens] : Object.values(E).map(v => v?.itens || [])) for (const i of L) if (i.titulo && i.url && codNoticia(i.url) === cod) return i; };
 function ir(e, n) {
  e.classList.add("cc-alvo");
  /* as fotos que vão carregando empurram a página: volta ao item algumas vezes, até a pessoa mexer */
  for (const ms of [0, 250, 800, 1800]) setTimeout(() => { if (n === vez && (!mexeu || !ms)) e.scrollIntoView({block: e.offsetHeight > innerHeight * .8 ? "start" : "center", behavior: "instant"}); }, ms);
 }
 function abrirLink() {
  const n = ++vez, [aba, cod] = location.hash.slice(1).split("/"); mexeu = false;
  document.querySelector(".cc-alvo")?.classList.remove("cc-alvo"); document.getElementById("cc-aviso")?.remove();
  const D = cod && document.getElementById(aba); if (!D?.matches(".div") || aba === "lupa") return;
  const ini = Date.now();
  (function procura() {
   if (n !== vez) return; decorar();
   const L = [...D.querySelectorAll("[data-cod]")].filter(x => x.dataset.cod === cod), e = L.find(x => x.offsetParent) || L.find(x => x.hidden && x.parentElement.offsetParent); /* o segundo caso é o item atrás do "Ver mais" */
   if (e) { e.hidden = false; return ir(e, n); }
   const i = noArquivo(cod); if (!i && Date.now() - ini < 8000 && /^(estaduais|federais|senadores|parlamentares|tempo)$/.test(aba)) return setTimeout(procura, 200);
   const s = document.createElement("section"); s.id = "cc-aviso"; s.className = "s band";
   s.innerHTML = i ? `<div class="wrap"><h2 class="sec">Notícia compartilhada com você</h2><p class="sub">Ela é de uma edição anterior. As notícias de hoje estão logo abaixo.</p><div class="grid"><article><span class="tag">${esc(i.tag)}</span><h3><a href="${/^https?:\/\//.test(i.url) ? esc(i.url) : "#"}" target="_blank" rel="noopener">${esc(i.titulo)}</a></h3><p>${esc(i.resumo)}</p><span class="src">${esc(i.fonte)} · ${esc(String(i.data).split("-").reverse().join("/"))}</span></article></div></div>`
     : `<div class="wrap"><h2 class="sec">Esta informação foi atualizada</h2><p class="sub">O item que compartilharam com você mudou ou saiu desta página. Veja abaixo o que está valendo, ou procure pelo assunto no Arquivo, no fim da página.</p></div>`;
   D.prepend(s); ir(s, n); s.classList.remove("cc-alvo");
  })();
 }
 let fila; new MutationObserver(() => { clearTimeout(fila); fila = setTimeout(decorar, 60); }).observe(document.body, {childList: true, subtree: true});
 decorar(); addEventListener("hashchange", abrirLink); document.readyState === "complete" ? abrirLink() : addEventListener("load", abrirLink);
})();
