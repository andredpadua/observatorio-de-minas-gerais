/* Aba Secretarias (pedida pelo André em 2026-12-22): desenha os dados de secretarias/dados.js.
   Os nomes do novo governo saem de CLEITINHO.equipe.lista, no index.html: mudou lá, muda aqui. */
(() => {
 const caixa = document.getElementById("secretarias"); if (!caixa || typeof SECRETARIAS_MG === "undefined") return;
 const S = SECRETARIAS_MG, EQ = typeof CLEITINHO === "undefined" ? {lista: [], url: ""} : CLEITINHO.equipe;
 const posse = new Date(2027, 0, 6), jaTomou = new Date() >= posse;
 const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
 const link = (u, t) => /^https?:\/\//.test(u || "") ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
 const mil = n => n.toLocaleString("pt-BR"), num = (n, c) => n.toLocaleString("pt-BR", {minimumFractionDigits: 0, maximumFractionDigits: c});
 const reais = v => v >= 1e9 ? `R$ ${num(v / 1e9, 2)} ${v < 1.995e9 ? "bilhão" : "bilhões"}` : v >= 1e6 ? `R$ ${num(v / 1e6, 1)} ${v < 1.95e6 ? "milhão" : "milhões"}` : `R$ ${num(v / 1e3, 0)} mil`;
 const curto = v => v >= 1e9 ? `${num(v / 1e9, 1)} bi` : `${num(v / 1e6, 0)} mi`;
 const PLOA = "https://www.almg.gov.br/projetos-de-lei/PL/6187/2026", LEI = "https://www.almg.gov.br/legislacao-mineira/texto/LEI/24313/2023/";
 const semNota = s => s.replace(/\s*\([^)]*\)/g, "").trim(), chave = s => semNota(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

 /* quem assume: o nome da lista da equipe vale mais; o daqui completa a descrição e cobre as pastas que não estão na lista */
 function novos(x) {
  const meus = x.novos || (x.novo?.nome ? [x.novo] : []), fonte = x.novo ? [x.novo.fonte, x.novo.url] : ["O Tempo", EQ.url];
  const L = EQ.lista.filter(r => x.pasta.test(r[0])).map(r => {
   const nome = semNota(r[1]), m = meus.find(y => chave(y.nome) === chave(nome));
   return {nome, st: "anunciado", area: m?.area || (/^cultura|^turismo/i.test(r[0]) && x.k === "cultura" ? semNota(r[0]) : ""), bio: m?.bio || "", fonte: m ? fonte : ["O Tempo", EQ.url]};
  });
  return L.length ? L : meus.map(y => ({...y, fonte}));
 }
 function quem(x) {
  const N = novos(x), [nome, desde, u] = x.atual;
  const novo = N.length ? N.map(n => `<div><small>${n.st === "cotado" ? "Mais cotado para o governo Cleitinho" : jaTomou ? "No governo Cleitinho" : "Assume com Cleitinho em 6 de janeiro"}${n.area ? `, ${esc(n.area)}` : ""} </small><b>${esc(n.nome)} </b><span class="st ${n.st === "cotado" ? "pend" : "ok"}">${n.st === "cotado" ? "sem anúncio oficial" : "nome anunciado"}</span> ${esc(n.bio)} <small>Fonte: ${link(n.fonte[1], n.fonte[0])}</small></div>`).join("")
   : `<div><small>No governo Cleitinho </small><b>${esc(x.semnome || "Nome não definido")}</b></div>`;
  return `<div class="sg-quem"><div><small>${jaTomou ? "Até a posse de Cleitinho" : "Hoje, no governo Simões"} </small><b>${esc(nome)} </b>${link(u, desde)} </div>${novo}</div>`;
 }
 /* cada secretaria passa para o lado: o nome fica parado; a descrição é o primeiro quadro e o resto vem ao lado (pedido do André em 2026-12-23) */
 const quadro = (t, h) => `<div>${t ? `<h4>${t} </h4>` : ""}${h}</div>`;
 const seta = (d, r, x, t) => `<button type="button" data-desl="${d}" aria-label="${r}: ${esc(x.nome)}"${d < 0 ? " disabled" : ""}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${t}"/></svg></button>`;
 function cartao(x) {
  const mg = x.pagina ? "https://www.mg.gov.br/instituicao_unidade/" + x.pagina : "";
  const O = x.orgaos.map(([n, o, v]) => `<li><span class="sg-par"><span>${esc(n)}</span> ${v ? `<b>${reais(v)}</b>` : ""} </span><small>${esc(o)}</small></li> `);
  const Q = [
   quadro("", `<p>${esc(x.oque)}</p>
   <dl class="sg-num"><div><dt>previstos para 2027 </dt><dd>${reais(x.orc)} </dd></div> <div><dt>servidores na ativa </dt><dd>${mil(x.ativos)}</dd></div></dl>
   ${x.nota ? `<p class="sg-nota">${esc(x.nota)}</p>` : ""}`),
   quadro("Quem comanda", quem(x)),
   quadro("Para onde vai o dinheiro", `<ul>${x.gasto.map(([t, v]) => `<li><span class="sg-par"><span>${esc(t)} </span><b>${reais(v)} </b></span><span class="sg-fio"><i style="width:${(v / x.orc * 100).toFixed(1)}%"></i></span></li> `).join("")}</ul>`),
   quadro("O que é tarefa dela", `<ul>${x.faz.map(t => `<li>${esc(t)}</li> `).join("")}</ul>`),
   O.length && quadro(`Órgãos, fundos e empresas ligados (${O.length})`, `<ul>${O.slice(0, O.length > 5 ? 4 : 5).join("")}</ul>${O.length > 5 ? `<details><summary>Mais ${O.length - 4}</summary> <ul>${O.slice(4).join("")}</ul></details>` : ""}`),
   x.numeros.length && quadro("Números da área", `<ul>${x.numeros.map(([v, t]) => `<li><b>${esc(v)}</b> ${esc(t)}</li> `).join("")}</ul><p class="src">Balanço do governo Simões para a transição. Fonte: ${link(x.balanco[1], `reunião de ${x.balanco[0]}`)}.</p>`),
   quadro("Endereço e contato", `<ul><li>Cidade Administrativa${x.onde ? `, ${esc(x.onde)}` : ""}, Belo Horizonte</li>${x.fone ? `<li>Telefone: <a href="tel:${x.fone.replace(/\D/g, "").replace(/^(?!0800)/, "+55")}">${esc(x.fone)}</a></li>` : ""}<li>${link(x.site, `Site da ${x.sigla}`)}${mg ? ` · ${link(mg, "Página no portal do estado")}` : ""}</li></ul>`)
  ].filter(Boolean);
  return `<article class="secr" id="sec-${x.k}">
   <span class="tag">${x.geral ? "Ligada ao gabinete do governador" : esc(x.sigla)}</span>
   <h3>${esc(x.nome)}</h3>
   <div class="desl" tabindex="0" role="group" aria-label="${esc(x.nome)}: informações">${Q.join(" ")}</div>
   <div class="desl-nav"><i class="on"></i>${"<i></i>".repeat(Q.length - 1)}${seta(-1, "Voltar", x, "M15 5l-7 7 7 7")}${seta(1, "Avançar", x, "M9 5l7 7-7 7")}</div>
   <p class="secc"><a href="#lupa/${encodeURIComponent(x.busca)}">Notícias e votações sobre ${esc(x.busca.replace(/"/g, ""))} →</a></p>
  </article>`;
 }
 const soma = S.lista.filter(x => !x.geral), B = [...S.lista].sort((a, b) => b.orc - a.orc), topo = B[0].orc;
 const assume = pasta => EQ.lista.find(r => chave(r[0]) === chave(pasta))?.[1];
 caixa.innerHTML = `
 <header class="hero band"><div class="wrap">
  <div><p class="kick">Governo de Minas</p><h1>As secretarias de Minas e quem comanda cada uma</h1><p class="lead">São ${soma.length} secretarias de Estado e a Secretaria-Geral. Veja o que cada uma faz, quem comanda, quanto deve gastar em 2027 e ${jaTomou ? "quem Cleitinho anunciou" : "quem assume com Cleitinho em 6 de janeiro"}.</p></div>
  <div class="fig"><h2>Orçamento de cada uma em 2027</h2><div class="bars">${B.map((x, i) => `<div class="bar"><span>${esc(x.nome.split(/,| e /)[0])}</span><i class="${i ? "" : "hi"}" style="width:${Math.max(.6, x.orc / topo * 100).toFixed(1)}%"></i><span>${curto(x.orc)}</span></div>`).join("")}</div><p class="src">Em reais. Fonte: ${link(PLOA, "proposta de Orçamento de 2027")}.</p></div>
 </div></header>
 <nav class="secnav" aria-label="Seções de Secretarias"><div class="wrap band scroll" style="padding-block:6px"><button type="button" data-go="sg-todas">As secretarias</button><button type="button" data-go="sg-planos">O que pode mudar</button><button type="button" data-go="sg-auto">Polícias e outros órgãos</button><button type="button" data-go="sg-ler">Sobre os números</button></div></nav>
 <section class="s band" id="sg-todas"><div class="wrap">
  <h2 class="sec">As secretarias</h2>
  <p class="sub">Toque em um nome para ir direto a ele e passe os quadros para o lado para ver os detalhes. Dados de ${S.atualizado.split("-").reverse().join("/")}.</p>
  <div class="chips" role="group" aria-label="Ir para a secretaria">${S.lista.map(x => `<button type="button" class="chip" data-go="sec-${x.k}">${esc(x.nome)}</button>`).join("")}</div>
  <div class="sg-lista">${S.lista.map(cartao).join("")}</div>
 </div></section>
 <section class="s band" id="sg-planos"><div class="wrap">
  <h2 class="sec">O que pode mudar com Cleitinho</h2>
  <p class="sub">Planos anunciados na transição para a estrutura do governo.</p>
  <div class="items">${S.planos.map(([t, x, d, f, u]) => `<div><span class="when">${d}</span><h3>${esc(t)}</h3><p>${esc(x)}</p><span class="src">Fonte: ${link(u, f)}</span></div>`).join("")}</div>
 </div></section>
 <section class="s band" id="sg-auto"><div class="wrap">
  <h2 class="sec">Quem responde direto ao governador</h2>
  <p class="sub">Polícias, bombeiros e órgãos de controle ficam fora das secretarias.</p>
  <div class="items">${S.autonomos.map(([n, o, v, q, p, nome]) => { const novo = assume(p) || nome; return `<div><h3>${esc(n)}</h3><p>${esc(o)}</p><p><b>${reais(v)}</b> previstos para 2027 e <b>${mil(q)}</b> servidores na ativa</p><p class="sg-chefe">${novo ? `Com Cleitinho: <b>${esc(novo)}</b>` : "Sem nome anunciado para o novo governo"}</p></div>`; }).join("")}</div>
 </div></section>
 <section class="s band" id="sg-ler"><div class="wrap">
  <h2 class="sec">Sobre os números</h2>
  <div class="cols" style="margin-top:18px">
   <div><h3>Orçamento de 2027</h3><p>Valores da ${link(PLOA, "proposta enviada pelo governo em outubro (PL 6.187/2026)")}. A Assembleia aprovou o texto com mudanças em 16 de dezembro, e o valor final de cada pasta pode ser outro.</p></div>
   <div><h3>Órgãos ligados</h3><p>Cada um tem orçamento próprio, que não entra no valor da secretaria. Empresas como Cemig e BDMG vivem de receita própria e aparecem sem valor.</p></div>
   <div><h3>Servidores na ativa</h3><p>Não incluem aposentados nem quem trabalha nos órgãos ligados. Na Saúde, por exemplo, os hospitais da Fhemig têm mais 12.671 servidores.</p></div>
   <div><h3>Tarefas</h3><p>Resumo da ${link(LEI, "Lei 24.313/2023")}, que define a estrutura do governo, com as mudanças feitas até 2026.</p></div>
   <div><h3>Endereço das secretarias</h3><p>Todas ficam na Cidade Administrativa, na Rodovia Papa João Paulo II, bairro Serra Verde, em Belo Horizonte.</p></div>
  </div>
 </div></section>`;
 for (const u of document.querySelectorAll("#secretarias .desl")) {
  const nav = u.nextElementSibling, pts = nav.querySelectorAll("i"), [vai, vem] = nav.querySelectorAll("button");
  const passo = () => u.children[1].offsetLeft - u.children[0].offsetLeft;
  const atual = () => u.scrollLeft + u.clientWidth >= u.scrollWidth - 2 ? pts.length - 1 : Math.round(u.scrollLeft / passo());
  u.addEventListener("scroll", () => { if (!u.clientWidth) return; const n = atual(); pts.forEach((p, i) => p.classList.toggle("on", i === n)); vai.disabled = !n; vem.disabled = n === pts.length - 1; }, {passive: true});
  nav.addEventListener("click", ev => { const b = ev.target.closest("button"); if (b) u.scrollTo({left: (atual() + +b.dataset.desl) * passo(), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"}); });
 }
})();
