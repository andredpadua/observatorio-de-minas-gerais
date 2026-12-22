/* Comentários dos leitores. O envio cai num formulário do Google; a planilha publica só as linhas que o André marca com "sim",
   e a página lê apenas essa lista de aprovados. Mesmo arquivo nos dois sites; data-site diz qual é. */
(() => {
 const {site, url} = document.currentScript.dataset;
 const FORM = "https://docs.google.com/forms/d/e/1FAIpQLScG_51_mi4myhwSEOfx7D1F5pLWG4Yq9BnyWcoUh9u2YkoIPw/formResponse";
 const CAMPOS = {nome: "entry.1909843295", texto: "entry.1513058527", noticia: "entry.2106789791", codigo: "entry.186136573"};
 const LISTA = "https://docs.google.com/spreadsheets/d/e/2PACX-1vSidsZWjwFMM7qg11Rvvkuuk0epiU6zC5Slc1g2QK4Bq_WgiHqPPy_sQunVqQSJ3t4_zHM47MGOD_YD/pub?gid=740467459&single=true&output=csv";
 const FOTOS = "https://script.google.com/macros/s/AKfycbwWKjSWph49wz0D2lr84ZLHMa_HAqO-tmMfjc7HaLYWAkjiGAM5kjM4eaXKVwoqAW3vTw/exec"; /* programa do Google que recebe as imagens e devolve só as aprovadas */
 const BALAO = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4.5h16v11.5H11l-5 4v-4H4z"/></svg>`;
 const $ = id => document.getElementById(id);
 const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 /* a mesma notícia aparece em mais de uma aba com o mesmo código: os comentários dela são os mesmos */
 const chave = c => { const [s, aba, cod] = String(c).trim().split("/"); return /^n[0-9a-z]+$/.test(cod || "") ? s + "/" + cod : [s, aba, cod].filter(Boolean).join("/"); };
 let L = [], leu = false;
 const de = c => L.filter(x => x.k === chave(c));
 /* resposta: o código leva "__" e a marca do comentário respondido, calculada do que a planilha publica */
 const marca = (...p) => { let h = 5381, g = 52711; for (const c of p.map(v => String(v).trim()).join("|")) { const n = c.codePointAt(0); h = Math.imul(h, 33) ^ n; g = Math.imul(g, 31) ^ n; } return (h >>> 0).toString(36) + (g >>> 0).toString(36); };
 /* cada resposta fica sob o primeiro comentário da conversa; se ele saiu da lista, ela aparece sozinha */
 function conversas() {
  const M = new Map(L.map(x => [x.id, x]));
  for (const x of L) x.filhos = [];
  for (const x of [...L].reverse()) {
   let p = M.get(x.pai), n = 0; x.para = p; x.solta = !p;
   while (p && M.has(p.pai) && n++ < 50) p = M.get(p.pai);
   if (p && p !== x) p.filhos.push(x); else x.solta = true;
  }
 }

 function csv(t) {
  const R = [[""]]; let asp = false;
  for (let i = 0; i < t.length; i++) {
   const c = t[i], r = R.at(-1);
   if (asp) { if (c !== '"') r[r.length - 1] += c; else if (t[i + 1] === '"') { r[r.length - 1] += '"'; i++; } else asp = false; }
   else if (c === '"') asp = true; else if (c === ",") r.push(""); else if (c === "\n") R.push([""]); else if (c !== "\r") r[r.length - 1] += c;
  }
  return R;
 }
 async function carregar() {
  try {
   const r = await fetch(LISTA, {credentials: "omit"}); if (!r.ok) throw 0;
   L = csv(await r.text()).filter(x => x.length >= 5 && x[2].trim() && x[4].startsWith(site + "/")).map(([data, nome, texto, noticia, codigo, foto]) => { const [cod, pai] = codigo.trim().split("__"); return {data, nome, texto, noticia, cod, pai, k: chave(cod), id: marca(data, nome, texto, codigo), foto: /^[0-9a-f]{16}$/.test(foto || "") ? foto : ""}; }).reverse();
   const dia = x => x.data.split("/").reverse().join(""); L.sort((a, b) => dia(b).localeCompare(dia(a))); /* a planilha intercala comentário com e sem imagem */
   conversas();
   leu = true;
  } catch { leu = false; }
  for (const b of document.querySelectorAll(".cm-bt")) rotulo(b);
  aba();
 }
 const item = (x, titulo, raiz) => `<li><p class="cm-quem"><b>${esc(x.nome)}</b>${raiz && x.para !== raiz ? ` para ${esc(x.para.nome)}` : ""} <span class="src">${esc(x.data)}</span>${x.pai && !raiz ? ` <span class="src">· ${esc(x.noticia.split(" · ")[0])}</span>` : ""}</p><p class="cm-txt">${esc(x.texto)}</p>${x.foto ? `<div class="cm-foto" data-foto="${x.foto}" data-de="${esc(x.nome)}"><span class="src">Carregando a imagem…</span></div>` : ""}${titulo && x.cod.split("/")[2] ? `<p class="src">Sobre: <a href="#${esc(x.cod.split("/").slice(1).map(encodeURIComponent).join("/"))}">${esc(x.noticia)}</a></p>` : ""}<button type="button" class="cm-resp" data-id="${x.id}" aria-expanded="false" aria-label="Responder a ${esc(x.nome)}">Responder</button>${x.filhos.length && !raiz ? `<ul class="cm-lista cm-filhos">${x.filhos.map(f => item(f, false, x)).join("")}</ul>` : ""}</li>`;
 const lista = (X, titulo) => `<ul class="cm-lista">${X.filter(x => x.solta).map(x => item(x, titulo)).join("")}</ul>`;

 /* imagem aprovada: só é pedida quando chega perto da tela */
 const vistas = new Map();
 const buscar = id => { if (!vistas.has(id)) vistas.set(id, fetch(`${FOTOS}?img=${id}`, {credentials: "omit"}).then(r => r.json()).then(j => { if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(j.imagem || "")) throw 0; return j.imagem; }).catch(e => { vistas.delete(id); throw e; })); return vistas.get(id); };
 const olho = new IntersectionObserver(E => { for (const {isIntersecting, target: d} of E) if (isIntersecting) {
  olho.unobserve(d);
  buscar(d.dataset.foto).then(u => { const i = new Image(); i.alt = `Imagem enviada por ${d.dataset.de}`; i.src = u; d.replaceChildren(i); }).catch(() => { d.firstElementChild.textContent = "A imagem não carregou agora."; });
 } }, {rootMargin: "300px"});
 const fotos = e => { for (const d of e.querySelectorAll("[data-foto]")) olho.observe(d); };

 /* reduz e regrava como JPEG no próprio aparelho: cabe no envio e perde os dados ocultos da foto, como o local */
 async function preparar(arq) {
  const u = URL.createObjectURL(arq);
  try {
   const i = new Image(); i.src = u; await i.decode();
   for (let lado = 1280; lado >= 480; lado *= .75) {
    const e = Math.min(1, lado / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(i.naturalWidth * e)); c.height = Math.max(1, Math.round(i.naturalHeight * e));
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
    for (const q of [.82, .7, .55]) { const d = c.toDataURL("image/jpeg", q); if (d.length < 175000) return d; }
   }
   throw 0;
  } finally { URL.revokeObjectURL(u); }
 }

 /* ---------- formulário ---------- */
 let ultimo = 0;
 const ficha = (id, quem) => `<form class="cm-form" novalidate><label for="${id}-n">Seu nome</label><input id="${id}-n" name="nome" maxlength="60" autocomplete="name" required><label for="${id}-t">${quem ? `Resposta a ${esc(quem)}` : "Comentário"}</label><textarea id="${id}-t" name="texto" maxlength="1000" rows="4" required></textarea><div class="cm-anexo"><input id="${id}-f" type="file" accept="image/*" class="cm-arq"><label for="${id}-f" class="cm-bt-arq">Anexar imagem</label><span class="cm-mini" hidden><img alt="Imagem escolhida"><button type="button" data-tira>Tirar imagem</button></span></div><input name="site" class="cm-isca" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="src">${quem ? "A resposta" : "O comentário"} e a imagem passam por leitura antes de aparecer. Seu nome, o texto e a imagem ficam públicos. Ofensa, acusação sem prova e dado pessoal não entram. Só mande imagem sua ou que você possa usar, sem documentos nem rosto de criança.</p><p class="cm-aviso" role="status"></p><button type="submit">Enviar ${quem ? "resposta" : "comentário"}</button></form>`;
 function ligar(f, titulo, cod) {
  const av = f.querySelector(".cm-aviso"), b = f.querySelector("[type=submit]");
  const arq = f.querySelector(".cm-arq"), mini = f.querySelector(".cm-mini"); let foto = "", lendo = null;
  const tirar = () => { foto = ""; lendo = null; arq.value = ""; mini.hidden = true; mini.firstElementChild.removeAttribute("src"); };
  f.querySelector("[data-tira]").addEventListener("click", () => { tirar(); arq.focus(); });
  arq.addEventListener("change", async () => {
   const a = arq.files[0]; if (!a) return; tirar(); av.textContent = "Preparando a imagem…"; const eu = lendo = preparar(a);
   try { const d = await eu; if (lendo !== eu) return; foto = d; mini.firstElementChild.src = d; mini.hidden = false; av.textContent = ""; }
   catch { if (lendo === eu) { tirar(); av.textContent = "Não foi possível ler essa imagem. Tente uma foto em JPG ou PNG."; } }
   if (lendo === eu) lendo = null;
  });
  f.addEventListener("submit", async ev => {
   ev.preventDefault();
   if (lendo) { av.textContent = "Espere a imagem ficar pronta."; return; }
   const nome = f.nome.value.trim(), texto = f.texto.value.trim();
   if (nome.length < 2) { av.textContent = "Escreva o seu nome."; f.nome.focus(); return; }
   if (texto.length < 3) { av.textContent = "Escreva o comentário."; f.texto.focus(); return; }
   if (Date.now() - ultimo < 20e3) { av.textContent = "Espere alguns segundos para enviar outro comentário."; return; }
   b.disabled = true; av.textContent = "Enviando…";
   try {
    if (foto && !f.site.value) {
     const r = await (await fetch(FOTOS, {method: "POST", credentials: "omit", body: JSON.stringify({nome, texto, noticia: titulo, codigo: cod, imagem: foto})})).json();
     if (!r.ok) { av.textContent = r.erro === "limite" ? "O site já recebeu muitas imagens hoje. Tire a imagem e envie só o texto, ou tente amanhã." : "A imagem não foi aceita. Tente outra ou envie só o texto."; b.disabled = false; return; }
    } else if (!f.site.value) await fetch(FORM, {method: "POST", mode: "no-cors", credentials: "omit", body: new URLSearchParams({[CAMPOS.nome]: nome, [CAMPOS.texto]: texto, [CAMPOS.noticia]: titulo, [CAMPOS.codigo]: cod})});
    ultimo = Date.now(); f.texto.value = ""; tirar(); av.textContent = `Obrigado! ${f.matches(".resposta") ? "A resposta foi enviada e aparece aqui depois de aprovada" : "O comentário foi enviado e aparece aqui depois de aprovado"}.`;
   } catch { av.innerHTML = `Não foi possível enviar. Confira a internet e tente de novo${location.hostname.endsWith("github.io") ? "" : `, ou <a href="${esc(url)}#comentarios" target="_blank" rel="noopener">comente pelo site</a>`}. Seu texto continua aqui.`; }
   b.disabled = false;
  });
 }

 document.addEventListener("click", ev => {
  const b = ev.target.closest(".cm-resp"); if (!b) return;
  const aberta = b.getAttribute("aria-expanded") === "true";
  for (const f of document.querySelectorAll(".cm-form.resposta")) f.remove();
  for (const o of document.querySelectorAll(".cm-resp")) o.setAttribute("aria-expanded", "false");
  const x = !aberta && L.find(x => x.id === b.dataset.id); if (!x) return;
  b.insertAdjacentHTML("afterend", ficha("cr", x.nome)); const f = b.nextElementSibling; f.classList.add("resposta");
  b.setAttribute("aria-expanded", "true"); ligar(f, `Resposta a ${x.nome} · ${x.noticia.replace(/^Resposta a .*? · /, "")}`, `${x.cod}__${x.id}`); f.nome.focus();
 });

 /* ---------- botão em cada notícia ---------- */
 const rotulo = b => { const n = de(b._cod).length; b.lastElementChild.textContent = n ? `Comentários (${n})` : "Comentar"; };
 function botoes() {
  for (const s of document.querySelectorAll(".cc-bt.largo")) {
   if (s.parentElement.matches(".cc-acoes") || !s._item?.cod || /^(tempo|comentarios)$/.test(s._item.aba)) continue;
   const g = document.createElement("div"), b = document.createElement("button"); g.className = "cc-acoes"; s.replaceWith(g);
   b.type = "button"; b.className = "cc-bt largo cm-bt"; b.innerHTML = BALAO + "<span></span>"; b._titulo = s._item.titulo; b._cod = `${site}/${s._item.aba}/${s._item.cod}`;
   g.append(s, b); rotulo(b);
  }
 }
 let caixa;
 document.addEventListener("click", ev => {
  const b = ev.target.closest(".cm-bt"); if (!b) return;
  if (!caixa) {
   caixa = document.createElement("dialog"); caixa.className = "cc-caixa cm-caixa"; caixa.setAttribute("aria-labelledby", "cm-tit"); document.body.append(caixa);
   caixa.addEventListener("click", e => { if (e.target === caixa || e.target.closest("[data-fecha]")) caixa.close(); });
  }
  const X = de(b._cod);
  caixa.innerHTML = `<div><h2 id="cm-tit">Comentários</h2><p>${esc(b._titulo)}</p>${X.length ? lista(X) : `<p class="src">${leu ? "Ninguém comentou ainda. Seja a primeira pessoa." : "Os comentários não carregaram agora, mas você pode enviar o seu."}</p>`}${ficha("cm")}<button type="button" data-fecha>Fechar</button></div>`;
  ligar(caixa.querySelector("form"), b._titulo, b._cod); caixa.showModal(); caixa.scrollTop = 0; fotos(caixa);
 });

 /* ---------- aba Comentários ---------- */
 const D = $("comentarios");
 D.innerHTML = `<section class="hero band"><div class="wrap"><div><p class="kick">Comentários</p><h1>O que os leitores dizem</h1><p class="lead">Comente qualquer notícia pelo botão que fica nela, ou deixe aqui um comentário geral, uma dúvida ou uma sugestão de pauta.</p></div></div></section>
 <section class="s band"><div class="wrap"><h2 class="sec">Comentários publicados</h2><div id="cm-todos"></div></div></section>
 <section class="s band"><div class="wrap"><h2 class="sec">Deixe o seu comentário</h2>${ficha("cg")}</div></section>`;
 ligar(D.querySelector("form"), "Comentário geral", site + "/geral");
 function aba() { $("cm-todos").innerHTML = L.length ? lista(L.filter(x => x.solta).slice(0, 200), true) : `<p class="sub">${leu ? "Nenhum comentário publicado ainda. Seja a primeira pessoa." : "Os comentários não carregaram agora. Atualize a página para tentar de novo."}</p>`; fotos($("cm-todos")); }

 let fila; new MutationObserver(() => { clearTimeout(fila); fila = setTimeout(botoes, 90); }).observe(document.body, {childList: true, subtree: true});
 botoes(); carregar();
})();
