/* Abas Deputados estaduais, Deputados federais e Senadores (pedidas pelo André em 2026-12-22).
   Os dados vêm de parlamentares/<casa>.json, feitos por parlamentares/gerar.py. */
(() => {
 const SITE = "https://andredpadua.github.io/observatorio-de-minas-gerais/";
 const CASAS = {
  estaduais: {
   kick: "Assembleia Legislativa de Minas Gerais", titulo: "Quem são os deputados e as deputadas estaduais", sobre: "na Assembleia", casa: "Assembleia", colega: ["deputado", "deputados"], unidade: "deputados estaduais", governo: "o Governo de Minas",
   mandato: "Mandato de fevereiro de 2023 a janeiro de 2027.", fonte: ["Dados abertos da Assembleia", "https://dadosabertos.almg.gov.br/"],
   notas: (D, n) => [
    ["Quais votos entram", `${n.proj} votações de projetos e ${n.vetos} de vetos do governador em Plenário, desde fevereiro de 2023, em que a Assembleia publica o voto de cada um. Quando houve dois turnos, vale o último com voto individual.`],
    ["Voto em veto", `Votar “sim” é manter o veto do governador. Para derrubar um veto são precisos 39 dos 77 votos.`],
    ["Com o Governo de Minas", `Compara o voto de cada um com a posição do governador nas votações divididas de projetos enviados por ele e de vetos dele. Votar “sim” ao projeto ou ao veto conta como voto com o governo.`],
    ["O que fica de fora", `Emendas votadas em separado, requerimentos e votações nas comissões. Em ${n.sem} projetos ou vetos não foi possível ler o voto de cada um.`]]},
  federais: {
   kick: "Câmara dos Deputados, bancada de Minas", titulo: "Quem são os deputados e as deputadas federais de Minas", sobre: "na Câmara", casa: "Câmara", colega: ["deputado", "deputados"], unidade: "deputados federais", governo: "o governo federal",
   mandato: "Mandato de fevereiro de 2023 a janeiro de 2027.", fonte: ["Dados abertos da Câmara", "https://dadosabertos.camara.leg.br/"],
   notas: (D, n) => [
    ["Quais votos entram", `${n.proj} projetos votados no Plenário da Câmara desde fevereiro de 2023 com voto individual. Vale o voto no texto principal, na última votação de cada um.`],
    ["O que fica de fora", `Outros ${n.sem} projetos passaram em votação simbólica, sem registro do voto de cada um. Destaques, requerimentos e votações nas comissões também não entram.`],
    ["Texto que muda de número", `Às vezes a Câmara aprova uma proposta nova dentro de uma antiga. Por isso uma emenda de 2004 pode trazer a reforma tributária de 2023.`]]},
  senadores: {
   kick: "Senado Federal, bancada de Minas", titulo: "Quem são os senadores de Minas", sobre: "no Senado", casa: "Senado", colega: ["senador", "senadores"], unidade: "senadores", governo: "o governo federal",
   mandato: "Cada estado tem três cadeiras, com mandato de oito anos.", fonte: ["Dados abertos do Senado", "https://www12.senado.leg.br/dados-abertos"],
   notas: (D, n) => [
    ["Quais votos entram", `${n.proj} projetos votados no Plenário do Senado desde fevereiro de 2023 com voto individual. Vale a última votação do texto principal de cada um.`],
    ["O que fica de fora", `Votações simbólicas, votações secretas (como a de indicações de autoridades), destaques e requerimentos.`]]}
 };
 const $ = id => document.getElementById(id);
 const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
 const link = (u, t) => /^https:\/\//.test(u || "") ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
 const dia = d => d.split("-").reverse().join("/");
 const pl = (n, um, mais) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : mais}`;
 const limpa = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
 const PASSO = 15, SIT = {lei: "apr", and: "tram", fora: "ini"};
 const estado = {};                                     // casa -> {D, filtro, busca}

 const chega = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
 const votosDe = (D, p, letra, veto) => D.votacoes.filter((v, i) => p.v[i] === letra && !!v.veto === veto).sort((a, b) => b.div - a.div);
 const conta = (D, p, letra, veto) => { let n = 0; D.votacoes.forEach((v, i) => { if (p.v[i] === letra && !!v.veto === veto) n++; }); return n; };

 /* listas longas: mostra 15 e um botão para ver mais */
 function lista(itens, linha) {
  const ul = document.createElement("ul"), caixa = document.createElement("div"); ul.className = "lst"; caixa.append(ul);
  let i = 0;
  const b = document.createElement("button"); b.type = "button"; b.className = "mais";
  const mostra = foca => {
   const antes = ul.children.length; ul.insertAdjacentHTML("beforeend", itens.slice(i, i + PASSO).map(linha).join("")); i += PASSO;
   const falta = itens.length - i; if (falta > 0) b.textContent = `Mostrar mais (faltam ${falta.toLocaleString("pt-BR")})`; else b.remove();
   if (foca) ul.children[antes]?.querySelector("a")?.focus({preventScroll: true});
  };
  if (itens.length > PASSO) caixa.append(b);
  b.addEventListener("click", () => mostra(true)); mostra(false);
  return caixa;
 }
 /* na Assembleia não há orientação publicada: "gov" marca projeto do governador e veto; nas casas federais, o que o líder do governo pediu */
 const orientou = v => !v.gov || v.veto ? "" : v.veto === false ? " · projeto do governador" : ` · governo federal orientou “${v.gov === "S" ? "sim" : "não"}”`;
 const linhaVoto = v => `<li>${link(v.u, v.t)}<small>${esc(v.r)} · ${dia(v.d)} · ${esc(v.res)}, ${esc(v.pl)}${v.div ? " · votação dividida" : ""}${orientou(v)}</small></li>`;

 function votos(C, D, p, veto) {
  const G = veto ? [["Votou para derrubar o veto", "N", ""], ["Votou para manter o veto", "S", ""], ["Absteve-se", "A", ""]]
   : [["Votou contra", "N", "v-nao"], ["Absteve-se", "A", ""], ["Em obstrução", "O", ""], ["Votou a favor", "S", "v-sim"], ["Não votou", "X", ""]];
  const f = document.createDocumentFragment();
  for (const [t, letra, cor] of G) {
   const L = votosDe(D, p, letra, veto); if (!L.length) continue;
   const h = document.createElement("h4"); h.className = cor; h.textContent = `${t} (${L.length.toLocaleString("pt-BR")})`; f.append(h, lista(L, linhaVoto));
  }
  return f;
 }
 const linhaProjeto = C => x => `<li>${link(x.u, x.t)}<small>${esc(x.r)} · ${dia(x.d)}${x.n > 1 ? ` · com mais ${pl(x.n - 1, C.colega[0], C.colega[1])}` : ""}</small><span class="st ${SIT[x.s]}">${x.lei ? link(x.lei, x.st) : esc(x.st)}</span></li>`;

 function perfil(casa, D, p) {
  const C = CASAS[casa], S = conta(D, p, "S", false), N = conta(D, p, "N", false), A = conta(D, p, "A", false) + conta(D, p, "O", false), V = ["S", "N", "A"].reduce((n, l) => n + conta(D, p, l, true), 0);
  let g = 0, t = 0; D.votacoes.forEach((v, i) => { if (v.gov && v.div && (p.v[i] === "S" || p.v[i] === "N")) { t++; if (p.v[i] === v.gov) g++; } });
  const func = [p.mesa && `<b>${esc(p.mesa)}</b> da ${C.casa}`, ...p.funcoes.map(([c, o]) => `${esc(c)}: ${esc(o)}`)].filter(Boolean);
  return `<article class="perfil" id="${casa}-${p.id}" data-id="${p.id}">
   <div class="topo">
    ${p.foto ? `<img src="${esc(p.foto)}" alt="Foto de ${esc(p.nome)}" width="112" height="140" loading="lazy">` : `<span class="semfoto"></span>`}
    <div><h3>${link(p.url, p.nome)}</h3>${p.completo && p.completo !== p.nome ? `<p class="src">${esc(p.completo)}</p>` : ""}
     <p class="partido">${esc(p.partido)}${p.partidoNome !== p.partido ? ` <span class="src">${esc(p.partidoNome)}</span>` : ""}</p>
     <div class="selos">${p.mesa ? `<span class="st mesa">${esc(p.mesa)}</span>` : ""}${p.desde ? `<span class="st ini">${p.suplente ? "Era suplente, no mandato" : "No mandato"} desde ${dia(p.desde)}</span>` : ""}</div>
    </div>
   </div>
   ${p.bio ? `<p>${esc(p.bio)}</p>` : ""}
   <div class="func"><h4>Função ${C.sobre}</h4>${func.length ? `<ul>${func.map(x => `<li>${x}</li>`).join("")}</ul>` : `<p class="src">Sem cargo de direção nem vaga de titular em comissão.</p>`}</div>
   <dl class="nums">
    <div><dt>${S === 1 ? "voto" : "votos"} a favor de projetos</dt><dd class="v-sim">${S.toLocaleString("pt-BR")}</dd></div>
    <div><dt>${N === 1 ? "voto" : "votos"} contra projetos</dt><dd class="v-nao">${N.toLocaleString("pt-BR")}</dd></div>
    <div><dt>${p.np === 1 ? "projeto próprio" : "projetos próprios"}${p.np ? `, ${p.nl === 0 ? "nenhum virou lei" : p.nl === 1 ? "1 virou lei" : p.nl + " viraram lei"}` : ""}</dt><dd>${p.np.toLocaleString("pt-BR")}</dd></div>
   </dl>
   ${t ? `<div><p class="src" style="margin:0">Com ${C.governo} em <b>${g} de ${t}</b> votações divididas</p><i class="albar"><i style="width:${Math.round(g / t * 100)}%"></i></i></div>` : ""}
   <div>
    ${p.np ? `<details data-q="projetos"><summary>Projetos de autoria própria (${p.np.toLocaleString("pt-BR")})</summary><div></div></details>` : ""}
    ${S + N + A ? `<details data-q="votos"><summary>Como votou nos projetos (${(S + N + A).toLocaleString("pt-BR")})</summary><div></div></details>` : ""}
    ${V ? `<details data-q="vetos"><summary>Como votou nos vetos do governador (${V})</summary><div></div></details>` : ""}
   </div>
  </article>`;
 }
 async function abrir(casa, det) {
  const corpo = det.lastElementChild; if (!det.open || corpo.dataset.pronto) return; corpo.dataset.pronto = 1;
  const {D} = estado[casa], p = D.perfis.find(x => x.id === +det.closest(".perfil").dataset.id), q = det.dataset.q;
  if (q !== "projetos") { corpo.append(votos(CASAS[casa], D, p, q === "vetos")); return; }
  corpo.innerHTML = `<p class="src">Carregando…</p>`;
  try { const L = await chega(`parlamentares/projetos/${casa}-${p.id}.json`); corpo.replaceChildren(lista(L, linhaProjeto(CASAS[casa]))); }
  catch { delete corpo.dataset.pronto; corpo.innerHTML = `<p class="src">A lista não carregou. Feche e abra de novo para tentar outra vez.</p>`; }
 }
 function cartoes(casa) {
  const {D, filtro, busca} = estado[casa], q = limpa(busca.trim());
  const L = D.perfis.filter(p => (filtro === "Todos" || (filtro === "Mesa Diretora" ? p.mesa : p.partido === filtro)) && (!q || limpa(p.nome + " " + p.completo).includes(q)));
  $(casa + "-list").innerHTML = L.map(p => perfil(casa, D, p)).join("") || `<p class="src">Ninguém encontrado com esse nome.</p>`;
  $(casa + "-n").textContent = L.length === D.perfis.length ? "" : `Mostrando ${L.length} de ${D.perfis.length}.`;
 }
 function montar(casa, D) {
  const C = CASAS[casa], T = D.perfis, q = {}; for (const p of T) q[p.partido] = (q[p.partido] || 0) + 1;
  const B = Object.entries(q).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), M = T.filter(p => p.sexo === "F").length, vetos = D.votacoes.filter(v => v.veto).length;
  const quem = M ? `${pl(M, "mulher", "mulheres")} e ${pl(T.length - M, "homem", "homens")}` : "todos homens";
  const FL = ["Todos", ...(T.some(p => p.mesa) ? ["Mesa Diretora"] : []), ...B.map(x => x[0])], n = {proj: (D.votacoes.length - vetos).toLocaleString("pt-BR"), vetos, sem: D.semNome};
  estado[casa] = {D, filtro: "Todos", busca: ""};
  const notas = [...C.notas(D, n),
   ["Quem não votou", `Quem faltou, estava de licença ou ainda não tinha assumido fica sem registro naquela votação, e isso não conta como voto contra.`],
   ["Votação dividida", `É aquela em que o lado que perdeu teve pelo menos um voto em cada dez. Elas aparecem primeiro nas listas, porque mostram melhor a diferença entre um e outro.${casa === "estaduais" ? "" : ` “Com o governo federal” usa só essas, e só quando o líder do governo orientou “sim” ou “não”.`}`],
   ["Autoria própria", `Projetos de lei, de lei complementar e de emenda à Constituição apresentados desde fevereiro de 2023, sozinho ou com outros. Emenda à Constituição só conta para quem assina primeiro.`]];
  $(casa).innerHTML = `
  <section class="hero band"><div class="wrap">
   <div><p class="kick">${esc(C.kick)}</p><h1>${esc(C.titulo)}</h1><p class="lead">São ${T.length} no exercício do mandato, ${quem}. Veja o partido, a função ${C.sobre}, os projetos que cada um propôs e como votou.</p></div>
   <div class="fig"><h2>Cadeiras por partido</h2><div class="bars">${B.map(([k, v], i) => `<div class="bar wide"><span>${esc(k)}</span><i class="${i ? "" : "hi"}" style="width:${Math.round(v / B[0][1] * 100)}%"></i><span>${v}</span></div>`).join("")}</div></div>
  </div></section>
  <section class="s band"><div class="wrap">
   <h2 class="sec">Perfil de cada um</h2>
   <p class="sub">Toque nos títulos com + para abrir a lista de projetos e de votos. ${esc(C.mandato)} Dados de ${dia(D.atualizado)}.</p>
   ${T.length > 9 ? `<div class="perfis-busca"><label for="${casa}-q">Procurar pelo nome</label><input type="search" id="${casa}-q" autocomplete="off"></div>
   <div class="chips" id="${casa}-filtros" role="group" aria-label="Filtrar">${FL.map(f => `<button type="button" class="chip" data-f="${esc(f)}" aria-pressed="${f === "Todos"}">${esc(f)}</button>`).join("")}</div>` : ""}
   <p class="src" id="${casa}-n" role="status"></p>
   <div class="perfis" id="${casa}-list"></div>
  </div></section>
  <section class="s band"><div class="wrap">
   <h2 class="sec">Como ler estes dados</h2>
   <div class="cols" style="margin-top:18px">${notas.map(([t, x]) => `<div><h3>${esc(t)}</h3><p>${esc(x)}</p></div>`).join("")}</div>
   <p class="src" style="margin-top:22px">Fonte: ${link(C.fonte[1], C.fonte[0])}. Nomes dos projetos simplificados.</p>
  </div></section>`;
  cartoes(casa);
  $(casa + "-q")?.addEventListener("input", e => { estado[casa].busca = e.target.value; cartoes(casa); });
  $(casa + "-filtros")?.addEventListener("click", e => {
   const b = e.target.closest("button"); if (!b) return; estado[casa].filtro = b.dataset.f;
   for (const x of b.parentElement.children) x.setAttribute("aria-pressed", x === b); cartoes(casa);
  });
  $(casa + "-list").addEventListener("toggle", e => { if (e.target.matches("details")) abrir(casa, e.target); }, true);
 }
 const aviso = (casa, t) => { $(casa).innerHTML = `<section class="hero band"><div class="wrap"><div><p class="kick">${esc(CASAS[casa].kick)}</p><h1>${esc(CASAS[casa].titulo)}</h1><p class="lead">${t}</p></div></div></section>`; };
 async function rota() {
  const casa = location.hash.slice(1).split("/")[0]; if (!CASAS[casa] || estado[casa]) return;
  estado[casa] = {}; aviso(casa, "Carregando os perfis…");
  try { montar(casa, await chega(`parlamentares/${casa}.json`)); }
  catch { delete estado[casa]; aviso(casa, `Os perfis não carregaram aqui. ${link(SITE + "#" + casa, "Abra esta parte no site")} ou atualize a página.`); }
 }
 addEventListener("hashchange", rota); rota();
})();
