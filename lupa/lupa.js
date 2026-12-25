/* Aba "Lupa" (pedida pelo André em 2026-12-22, nos dois observatórios; este arquivo é igual nos dois): pesquisa por assunto
   em todo o conteúdo do site. Nada é cadastrado à mão: o índice é montado no aparelho do leitor, a partir das edições (EDICOES),
   do que está escrito nas outras abas e dos dados dos parlamentares. O link #lupa/assunto abre a pesquisa pronta. */
(() => {
 const caixa = document.getElementById("lupa"); if (!caixa) return;
 const BASE = "https://andredpadua.github.io/", MG = caixa.dataset.site === "mg";
 const S = MG ? {onde: "o Observatório da Política Mineira", ex: "Ex.: IPVA, barragens, Cemig",
   lead: "Notícias de todas as edições, números, prazos, promessas, votações, projetos de lei e quem é quem, tudo sobre um assunto só.",
   sugestoes: ["IPVA", "Propag", "Cemig", "Copasa", "salário mínimo", "ICMS", "barragens", "terras raras", "Serra do Curral", "Uberlândia", "teto de gastos", "polícia penal"],
   outro: {nome: "Observatório da Política em Lavras", url: BASE + "observatorio-da-politica-em-lavras/"}}
  : {onde: "o Observatório da Política em Lavras", ex: "Ex.: IPTU, enchente, Copasa",
   lead: "Notícias de todas as edições, compras da Prefeitura, prazos, votações, projetos de lei e quem é quem, tudo sobre um assunto só.",
   sugestoes: ["IPTU", "Nova Era", "Copasa", "orçamento", "ônibus", "enchentes", "creche", "Lavrasprev", "comércio", "asfalto", "saúde", "Finisa"],
   outro: {nome: "Observatório da Política Mineira", url: BASE + "observatorio-de-minas-gerais/"}};
 const TIPOS = {como: "Como votou", noticias: "Notícias", numeros: "Números", datas: "Datas e prazos", contexto: "Quadros e explicações", quem: "Quem é quem", votacoes: "Votações", projetos: "Projetos de lei", videos: "Vídeos do canal"};
 const CASAS = {estaduais: "Assembleia de Minas", federais: "Câmara dos Deputados", senadores: "Senado"};
 const FORA = new Set(["lupa", "tempo", "comentarios", "instalar", ...Object.keys(CASAS)]); /* abas sem texto próprio para o índice (as três casas entram pelos dados) */
 const POUCOS = 5, PASSO = 20;
 const ICONE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19v-3a7 7 0 0 1 7-7h9M15.5 4.5 20 9l-4.5 4.5"/></svg>`; /* igual ao de compartilhar.js */

 const $ = id => document.getElementById(id);
 const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
 const web = u => /^https?:\/\//.test(u || "") ? u : "";
 const resumo = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); }; /* igual ao de compartilhar.js */
 const mil = n => n.toLocaleString("pt-BR");
 const nomeAba = k => ($("t-" + k)?.textContent || "").trim();
 const dataBr = d => /^\d{4}-\d{2}-\d{2}$/.test(d || "") ? d.split("-").reverse().join("/") : "";
 /* sem acento e em minúsculas, com o MESMO número de letras do original, para marcar o trecho no lugar certo */
 const limpa = s => s.replace(/[^\x00-\x7f]/g, c => c.normalize("NFD")[0].toLowerCase()[0]).toLowerCase();

 /* ---------- índice ---------- */
 const MESES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
 /* primeira data escrita num texto, como AAAA-MM-DD, AAAA-MM ou AAAA, conforme o que o texto diz */
 function achaData(t) {
  t = limpa(t || ""); let m; const z = n => String(n).padStart(2, "0"), mes = s => z(MESES.indexOf(s.slice(0, 3)) + 1), M = "(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*";
  if (m = t.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/)) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${z(m[2])}-${z(m[1])}`;
  if (m = t.match(new RegExp(`\\b(\\d{1,2})(?:º)? (?:de )?${M} (?:de )?(\\d{4})`))) return `${m[3]}-${mes(m[2])}-${z(m[1])}`;
  if (m = t.match(new RegExp(`\\b${M} (?:de )?(\\d{4})`))) return `${m[2]}-${mes(m[1])}`;
  return (m = t.match(/\b(20\d{2}|19\d{2})\b/)) ? m[1] : "";
 }
 function texto(e) {
  if (!e) return ""; const c = e.cloneNode(true);
  c.querySelectorAll("button, .cc-acoes, .ct-par, figure, svg, script").forEach(x => x.remove());
  c.querySelectorAll("p, div, li, td, h3, h4, small, br, dt, dd").forEach(x => x.after(" "));
  return c.textContent.replace(/\s+/g, " ").replace(/ ([.,;:!?)])/g, "$1").trim();
 }
 const pronto = x => { x.nt = limpa(x.titulo); x.n = limpa([x.titulo, x.texto, x.extra].filter(Boolean).join(" \n ")); return x; };

 function noticias() {
  const L = [], iguais = new Set(), novas = new Set();
  EDICOES.forEach((E, n) => {
   const abas = E.itens ? {hoje: E} : E, vistas = [];
   for (const [aba, v] of Object.entries(abas)) {
    if (aba === "destaques" || !Array.isArray(v?.itens)) continue;
    for (const i of v.itens) {
     if (!i.titulo || iguais.has(i.url + i.titulo) || novas.has(aba + i.url)) continue; /* a edição mais nova da mesma notícia é a que vale */
     iguais.add(i.url + i.titulo); vistas.push(aba + i.url);
     L.push({tipo: "noticias", aba: aba === "formiga" ? "lavras" : aba, onde: i.tag, titulo: i.titulo, texto: i.resumo, extra: i.angulo && "Ângulo: " + i.angulo, url: i.url, fonte: i.fonte, data: i.data, cod: n || aba === "lavras" || aba === "formiga" ? "" : "n" + resumo(i.url || "")});
    }
   }
   vistas.forEach(x => novas.add(x));
  });
  return L;
 }
 function dasAbas() {
  const L = [], vistos = new Map();
  const por = x => { /* o mesmo item pode estar em dois lugares: fica um, de preferência o que mostra a fonte */
   const k = x.tipo + limpa(x.titulo + (x.tipo === "videos" ? "" : x.texto)), ja = vistos.get(k); if (!x.titulo) return;
   if (!ja) { vistos.set(k, x); L.push(x); } else if (!ja.url && x.url) Object.assign(ja, x);
  };
  for (const e of document.querySelectorAll(".div article, .div .items > div, .div .cols > div, .div .kpi, .div .vcard, .div ul.ag > li, .div .tl > li, .div tbody > tr")) {
   const D = e.closest(".div"), aba = D.id, sec = e.closest("section");
   if (FORA.has(aba) || e.matches(".perfil, .voto") || (!e.matches("article") && e.closest("article")) || sec?.id === "v-notas" || (e.matches(".apura") && aba !== "apuracao")) continue;
   const l = e.querySelector("a[href^=http]"), x = {tipo: "contexto", aba, onde: texto(sec?.querySelector("h2")), cod: e.dataset.cod || "", url: l?.getAttribute("href"), fonte: texto(l)};
   const h = e.querySelector("h3"), sobra = (...tira) => { const c = e.cloneNode(true); for (const t of tira) c.querySelectorAll(t).forEach(y => y.remove()); return texto(c); };
   if (e.matches(".vcard")) por({...x, tipo: "videos", onde: "", titulo: texto(e.querySelector(".vt")), texto: texto(e.querySelector(".vwhy")), url: e.href, fonte: "YouTube, @andredpadua"});
   else if (aba === "destaques" || (e.matches("article") && /^n[0-9a-z]+$/.test(x.cod))) continue; /* notícias já vieram das edições */
   else if (e.matches(".kpi")) { const per = texto(e.querySelector(".src")); por({...x, tipo: "numeros", titulo: `${texto(e.querySelector("b"))}: ${texto(e.querySelector("span"))}`, texto: texto(e.querySelector("p")), quando: per.includes(" · ") ? per.split(" · ").pop() : "", data: achaData(per)}); }
   else if (e.matches("ul.ag > li")) { const q = texto(e.querySelector(".d")).replace(/ ?já passou$/, ""); por({...x, tipo: "datas", titulo: texto(e.querySelector("p")), texto: "", quando: q, data: achaData(q)}); }
   else if (e.matches(".tl > li")) { const y = texto(e.querySelector(".y")); por({...x, titulo: `${y}: ${texto(e.querySelector(".v"))}`, texto: texto(e.lastElementChild).replace(texto(e.querySelector(".v")), "").trim(), data: achaData(y)}); }
   else if (e.matches("tr")) {
    const T = [...e.closest("table").querySelectorAll("thead th")].map(texto), c0 = e.cells[0], b = c0.querySelector("b"), t = texto(b || c0);
    const resto = b ? (c => { c.querySelectorAll(".num, b").forEach(y => y.remove()); return texto(c); })(c0.cloneNode(true)) : "";
    const campos = [...e.cells].slice(1).map((c, i) => [T[i + 1], texto(c)]).filter(([k, v]) => v && !/^(fonte|edital)$/i.test(k || ""));
    por({...x, tipo: /equipe/.test(sec?.id) ? "quem" : /voto/.test(e.closest("table").id) ? "votacoes" : "contexto", titulo: t, texto: [...campos.map(([k, v]) => k ? `${k}: ${v}` : v), resto].filter(Boolean).join(" · "), data: achaData([...e.cells].slice(1).map(texto).join(" ")) || achaData(texto(c0))});
   }
   else if (e.matches(".secr")) por({...x, tipo: "quem", titulo: `Secretaria: ${texto(h)}`, texto: sobra("h3", ":scope > .tag", ".secc", ".secv"), url: "", data: ""});
   else if (h) { const w = texto(e.querySelector(".when")); por({...x, titulo: texto(h), texto: sobra("h3", ".when", ".selo", ":scope > .tag", ":scope > .src", ".docs"), quando: w.replace(/(\d\d\/\d\d\/)(\d\d)$/, "$120$2"), data: achaData(w || texto(e.querySelector(".src")))}); }
  }
  return L;
 }

 const pessoas = []; /* {nome, partido, id, casa, partes} */
 const LETRA = {S: "votou a favor", N: "votou contra", A: "se absteve", O: "ficou em obstrução", X: "não votou"}, LVETO = {S: "votou para manter o veto", N: "votou para derrubar o veto", A: "se absteve", O: "ficou em obstrução", X: "não votou"};
 const GRUPO = {S: "A favor", N: "Contra", A: "Abstenção", O: "Obstrução", X: "Não votaram"}, GVETO = {...GRUPO, S: "Para manter o veto", N: "Para derrubar o veto"};
 const LIGA = new Set("a o as os e de da do das dos em no na nos nas ao aos à às por para pra com sem um uma que se sobre".split(" ").map(limpa));
 function gente(casa, aba, P, funcoes, prefixo, sobre) {
  return P.map(p => {
   pessoas.push({nome: p.nome, partido: p.partido, id: p.id, casa, partes: limpa(p.nome).split(/[^a-z0-9]+/).filter(x => x && !LIGA.has(x))});
   return {tipo: "quem", aba, onde: sobre, titulo: p.nome + (p.partido ? ` (${p.partido})` : ""), texto: [p.completo !== p.nome && p.completo + ".", p.bio, funcoes(p)].filter(Boolean).join(" "), url: p.url, fonte: "página oficial", cod: prefixo + p.id};
  });
 }
 const votacao = (casa, aba, v, voto, extra) => ({tipo: "votacoes", aba, onde: extra.sobre, titulo: v.t, texto: [extra.oque, `${v.r}. ${v.res}, ${v.pl}.`].filter(Boolean).join(" "), url: extra.url, fonte: extra.fonte, data: v.d, casa, voto, veto: !!v.veto});
 const lei = (r, t, d, st, nomes, n, url, fonte, onde, aba) => ({tipo: "projetos", aba, onde, titulo: t, texto: `${r}, de ${nomes.slice(0, 6).join(", ")}${n > nomes.slice(0, 6).length ? ` e mais ${n - nomes.slice(0, 6).length}` : ""}. Situação: ${st}.`, url, fonte, data: d});

 function daCamara() { /* Lavras: vereadores.js já está na página */
  if (typeof PERFIS === "undefined") return [];
  const site = "https://sapl.lavras.mg.leg.br/materia/", autores = {}, expl = {};
  for (const p of PERFIS.perfis) for (const i of p.autor) (autores[i] ||= []).push(p.nome);
  if (typeof VOTACOES !== "undefined") for (const v of VOTACOES) expl[v.url.split("/").pop()] = v.oque;
  return [...gente("camara", "vereadores", PERFIS.perfis, p => [p.mesa && p.mesa + " da Câmara", p.mesaNova && `${p.mesaNova} da Câmara a partir de ${dataBr(PERFIS.mesaNova)}`, p.estado, ...p.comissoes.map(([k, n]) => `${k}: ${n}`)].filter(Boolean).map(x => x + ".").join(" "), "ver-", "Câmara Municipal"),
   ...PERFIS.votacoes.map(v => votacao("camara", "vereadores", v, p => v.v[p.id], {sobre: "Câmara Municipal", oque: expl[v.id], url: site + v.id, fonte: "Câmara de Lavras (SAPL)"})),
   ...Object.entries(PERFIS.projetos).map(([i, x]) => lei(x.r, x.t, x.d, x.st, autores[i] || ["vereadores"], x.n, site + i, "Câmara de Lavras (SAPL)", "Câmara Municipal", "vereadores"))];
 }
 const chega = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
 async function daCasa(casa) { /* Minas: perfis e votos num arquivo, projetos de lei em outro */
  const [D, P] = await Promise.all([chega(`parlamentares/${casa}.json`), chega(`parlamentares/busca-${casa}.json`)]), sobre = CASAS[casa], nome = new Map(D.perfis.map(p => [p.id, p.nome]));
  return [...gente(casa, casa, D.perfis, p => [p.mesa && [p.mesa, sobre], ...p.funcoes].filter(Boolean).map(([c, o]) => `${c}: ${o}.`).join(" "), casa + "-", sobre),
   ...D.votacoes.map((v, i) => votacao(casa, casa, v, p => D.perfis.find(x => x.id === p.id)?.v[i], {sobre, url: v.u, fonte: sobre})),
   ...P.map(([r, t, d, st, ids, n, u]) => lei(r, t, d, st, ids.map(i => nome.get(i)).filter(Boolean), n, u, sobre, sobre, casa))];
 }
 let I, espera = 0, falhou = false;
 function montar() {
  if (I) return;
  I = [...(typeof EDICOES === "undefined" ? [] : noticias()), ...dasAbas(), ...(MG ? [] : daCamara())].map(pronto);
  if (MG) buscarCasas(Object.keys(CASAS));
 }
 let faltam = [];
 function buscarCasas(L) {
  espera = L.length; falhou = false; faltam = [];
  for (const casa of L) daCasa(casa).then(x => { I.push(...x.map(pronto)); }, () => { falhou = true; faltam.push(casa); }).then(() => { espera--; if (q) procurar(); });
 }

 /* ---------- pesquisa ---------- */
 const re = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
 /* a palavra e o seu plural; nada de pedaço de palavra: "vale" não traz "valer" */
 function forma(w) {
  if (/^\d{4,}$/.test(w)) return w.replace(/\B(?=(\d{3})+$)/g, "\\.?");
  if (w.length < 4 || /[^a-z]/.test(w)) return re(w);
  for (const [fim, troca] of [[/(ao|oes|aes|aos)$/, "(ao|oes|aes|aos)"], [/([aeou])(l|is)$/, "$1(l|is)"], [/(il|is)$/, "(il|is|eis)"], [/(m|ns)$/, "(m|ns)"], [/([rzs])es$/, "$1(e|es)?"], [/([rz])$/, "$1(es)?"], [/s?$/, "s?"]]) if (fim.test(w)) return w.replace(fim, troca);
 }
 const inteira = f => new RegExp(`(^|[^a-z0-9])(${f})(?![a-z0-9])`, "g"), comeco = w => new RegExp(`(^|[^a-z0-9])(${re(w)}[a-z0-9]*)`, "g");
 const tem = (r, s) => { r.lastIndex = 0; return r.test(s); };
 function ler(t) {
  const sim = [], nao = [], palavras = [];
  for (const m of limpa(t).matchAll(/(-?)"([^"]+)"|(\S+)/g)) {
   if (m[2]) { const f = m[2].trim().split(/\s+/).map(re).join("\\s+"); if (f) (m[1] ? nao : sim).push(inteira(f)); continue; }
   const menos = /^-./.test(m[3]), w = m[3].replace(/^[^a-z0-9]+|[^a-z0-9%]+$/g, ""); if (!w || (LIGA.has(w) && !menos)) continue;
   if (menos) { nao.push(inteira(forma(w))); continue; }
   let r = inteira(forma(w)); if (w.length > 2 && !I.some(x => tem(r, x.n))) r = comeco(w); /* ainda digitando, ou palavra que o site só usa em outra forma */
   sim.push(r); palavras.push([w, r]);
  }
  return {sim, nao, palavras};
 }
 /* "Fulano + assunto": mostra o voto da pessoa em cada votação do assunto */
 const TITULO = new Set(["professor", "professora", "doutor", "doutora", "delegado", "delegada", "coronel", "sargento", "pastor", "enfermeira", "enfermeiro", "subtenente", "capitao", "cabo", "mestre", "padre"]);
 const PEDE = new Set(["como", "votou", "votaram", "voto", "votos", "vota"]);
 function comoVotou({palavras, nao}) {
  const W = new Set(palavras.map(x => x[0])), L = [];
  for (const p of pessoas) {
   const p0 = p.partes[0], so = p0?.length > 4 && !TITULO.has(p0) && W.has(p0) && pessoas.filter(o => o.partes.includes(p0)).length === 1;
   if (!p.partes.length || !(so || p.partes.every(x => W.has(x)))) continue;
   const R = palavras.filter(([w]) => !p.partes.includes(w) && !PEDE.has(w)).map(x => x[1]); if (!R.length) continue;
   for (const v of I) if (v.voto && v.casa === p.casa && R.every(r => tem(r, v.n)) && !nao.some(r => tem(r, v.n))) {
    const c = v.voto(p); if (LETRA[c]) L.push({...v, tipo: "como", selo: [`${p.nome} ${(v.veto ? LVETO : LETRA)[c]}`, c]});
   }
  }
  return L;
 }
 const ate = d => (d || "").padEnd(10, "~"); /* mês ou ano sem dia só passa quando termina */
 const hojeIso = new Date().toLocaleDateString("sv-SE");
 const ordena = (A, sim) => {
  const p = new Map(A.map(x => [x, sim.filter(r => tem(r, x.nt)).length]));
  return A.sort((a, b) => {
   if (a.tipo === "datas" && b.tipo === "datas") { const fa = ate(a.data) >= hojeIso, fb = ate(b.data) >= hojeIso; return fa !== fb ? (fa ? -1 : 1) : fa ? a.data.localeCompare(b.data) : b.data.localeCompare(a.data); }
   return p.get(b) - p.get(a) || (b.data || "").localeCompare(a.data || "");
  });
 };

 let q = "", tipo = "tudo", topico = "", periodo = "", quantos = PASSO, B, achados = [], parte = false, mostrados = [];
 function procurar() {
  montar(); B = ler(q); parte = false;
  const passa = x => !B.nao.some(r => tem(r, x.n));
  achados = B.sim.length ? I.filter(x => B.sim.every(r => tem(r, x.n)) && passa(x)) : [];
  const votos = comoVotou(B);
  if (!achados.length && !votos.length && !espera && B.sim.length > 1) {
   let m = 1; const P = I.filter(passa).map(x => [x, B.sim.filter(r => tem(r, x.n)).length]); for (const [, n] of P) m = Math.max(m, n);
   achados = P.filter(([, n]) => n === m).map(x => x[0]); parte = achados.length > 0;
  }
  achados = [...votos, ...ordena(achados, B.sim)]; desenhar();
 }

 /* ---------- tela ---------- */
 function marcar(s, max = 420) {
  s = String(s || ""); const n = limpa(s), F = [];
  for (const r of B.sim) { r.lastIndex = 0; let m; while (m = r.exec(n)) F.push([m.index + m[1].length, m.index + m[0].length]); }
  F.sort((a, b) => a[0] - b[0]);
  let i = 0, fim = s.length;
  if (s.length > max) { i = F.length && F[0][0] > max * .6 ? s.lastIndexOf(" ", F[0][0] - max * .3) + 1 : 0; fim = Math.min(s.length, i + max); if (fim < s.length) fim = Math.max(i + 1, s.lastIndexOf(" ", fim)); }
  let h = i ? "… " : "";
  for (const [a, b] of F) { if (a < i || b > fim) continue; h += esc(s.slice(i, a)) + `<mark>${esc(s.slice(a, b))}</mark>`; i = b; }
  return h + esc(s.slice(i, fim)) + (fim < s.length ? " …" : "");
 }
 /* notícias de Lavras e Formiga têm página própria no site da cidade, não aqui */
 const naCidade = {};
 for (const c of ["lavras", "formiga"]) { const u = `${BASE}observatorio-da-politica-em-${c}/noticias/`; chega(u + "enderecos.json").then(P => { for (const k in P) naCidade[k] = `${u}${P[k]}/`; }, () => {}); }
 /* o que o botão Compartilhar de cada resultado envia; quem abre a caixa e monta o link é compartilhar.js:
    notícia vai na página própria (ou, sem ela, na aba onde saiu), o que tem lugar no site vai no lugar, e o resto vai na fonte */
 function envio(x) {
  const titulo = (x.selo ? `${x.selo[0]}: ${x.titulo}` : x.titulo).replace(/\s+/g, " ").trim(), noticia = x.tipo === "noticias";
  const cod = x.cod || (noticia && x.url && $(x.aba) ? "n" + resumo(x.url) : "");
  return cod ? {aba: x.aba, cod, titulo, noticia, get destino() { return noticia && x.aba === "lavras" ? naCidade[resumo(titulo)] : ""; }} : web(x.url) ? {titulo, fonte: x.url, noticia} : {aba: "lupa", cod: encodeURIComponent(q), titulo};
 }
 function item(x) {
  const n = mostrados.push(x) - 1, quando = x.quando || dataBr(x.data), onde = [nomeAba(x.aba), x.onde].filter((t, i, L) => t && L.indexOf(t) === i).join(" · ");
  return `<li class="lp-item"><p class="lp-onde">${esc(onde)}${quando && x.tipo !== "datas" ? ` · ${esc(quando)}` : ""}</p>
   ${x.tipo === "datas" ? `<p class="lp-dia">${esc(quando)}</p>` : ""}<h3>${marcar(x.titulo)}</h3>
   ${x.selo ? `<p class="lp-voto ${{S: "sim", N: "nao"}[x.selo[1]] || ""}">${esc(x.selo[0])}</p>` : ""}${x.texto ? `<p>${marcar(x.texto)}</p>` : ""}${x.extra && B.sim.some(r => tem(r, limpa(x.extra))) ? `<p class="ang">${marcar(x.extra)}</p>` : ""}
   ${x.voto ? `<details data-n="${n}"><summary>${/federais|senadores/.test(x.casa) ? "Como votou a bancada de Minas" : "Como votou cada um"}</summary><div></div></details>` : ""}
   <p class="lp-links">${web(x.url) ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${x.tipo === "videos" ? "Assistir no YouTube" : "Fonte: " + esc(x.fonte)}</a>` : ""}${x.cod ? `<a class="lp-ir" href="#${x.aba}/${esc(x.cod)}">Ver em ${esc(nomeAba(x.aba))}</a>` : ""}<button type="button" class="cc-bt" data-n="${n}" title="Compartilhar" aria-label="Compartilhar: ${esc(x.titulo.slice(0, 120))}">${ICONE}</button></p></li>`;
 }
 function votosDe(x) {
  const G = {}; for (const p of pessoas) if (p.casa === x.casa) { const c = x.voto(p); if (LETRA[c]) (G[c] ||= []).push(`${p.nome} (${p.partido})`); }
  return Object.keys(LETRA).filter(c => G[c]).map(c => `<p><b>${(x.veto ? GVETO : GRUPO)[c]} (${G[c].length}):</b> ${esc(G[c].join(", "))}</p>`).join("");
 }
 function desenhar() {
  const res = $("lp-res"), vazio = !B?.sim.length; mostrados = [];
  $("lp-inicio").hidden = $("lp-lead").hidden = !vazio; $("lp-filtros").hidden = vazio || !achados.length; $("lp-comp").hidden = vazio || !achados.length; $("lp-outro").hidden = vazio;
  if (vazio) { res.innerHTML = ""; $("lp-n").textContent = ""; return; }
  $("lp-outro").innerHTML = `<a href="${S.outro.url}#lupa/${encodeURIComponent(q)}">Pesquisar “${esc(q)}” no ${S.outro.nome}</a>`;
  const abas = {}; for (const x of achados) abas[x.aba] = (abas[x.aba] || 0) + 1; if (!abas[topico]) topico = "";
  $("lp-topico").innerHTML = `<option value="">Todos os tópicos</option>` + Object.keys(abas).sort((a, b) => abas[b] - abas[a]).map(k => `<option value="${k}"${k === topico ? " selected" : ""}>${esc(nomeAba(k))} (${mil(abas[k])})</option>`).join("");
  const desde = periodo && new Date(Date.now() - periodo * 864e5).toLocaleDateString("sv-SE");
  const L = achados.filter(x => (!topico || x.aba === topico) && (!desde || (x.data && ate(x.data) >= desde))), G = {}; for (const x of L) (G[x.tipo] ||= []).push(x);
  if (tipo !== "tudo" && !G[tipo]) tipo = "tudo";
  let K = Object.keys(TIPOS).filter(k => G[k]);
  if (G.quem && !topico && B.sim.every(r => tem(r, G.quem[0].nt))) K = ["quem", ...K.filter(k => k !== "quem")]; /* pesquisou uma pessoa: ela vem primeiro */
  const foco = document.activeElement?.closest?.("#lp-tipos button")?.dataset.t;
  $("lp-tipos").innerHTML = [["tudo", "Tudo", L.length], ...K.map(k => [k, TIPOS[k], G[k].length])].map(([k, t, n]) => `<button type="button" class="chip" data-t="${k}" aria-pressed="${k === tipo}">${t} (${mil(n)})</button>`).join("");
  if (foco) $("lp-tipos").querySelector(`[data-t="${foco}"]`)?.focus({preventScroll: true});
  $("lp-n").innerHTML = (parte ? `Nada tem todas as palavras juntas. Estes ${mil(L.length)} têm parte delas.` : L.length ? `<b>${mil(L.length)}</b> resultado${L.length === 1 ? "" : "s"} para “${esc(q)}”.` : achados.length ? "Nada nesse período. Escolha outro período para ver mais." : espera ? "" : `Nada sobre “${esc(q)}” por aqui. Tente uma palavra só ou outro jeito de escrever.`)
   + (espera ? " Procurando também nas votações e nos projetos de lei…" : falhou ? ` As votações e os projetos de lei não carregaram. <button type="button" id="lp-denovo">Tentar de novo</button>` : "");
  res.innerHTML = K.filter(k => tipo === "tudo" || k === tipo).map(k => {
   const max = tipo === "tudo" ? POUCOS : quantos, n = G[k].length;
   return `<section class="lp-grupo"><h2 class="lp-h">${TIPOS[k]} <small>${mil(n)}</small></h2><ul>${G[k].slice(0, max).map(item).join("")}</ul>${n > max ? tipo === "tudo" ? `<button type="button" class="lp-mais" data-t="${k}">Ver todos: ${TIPOS[k].toLowerCase()} (${mil(n)})</button>` : `<button type="button" class="lp-mais">Mostrar mais (faltam ${mil(n - max)})</button>` : ""}</section>`;
  }).join("");
  for (const b of res.querySelectorAll(".cc-bt")) b._item = envio(mostrados[b.dataset.n]);
  $("lp-comp")._item = {aba: "lupa", cod: encodeURIComponent(q), titulo: `Tudo sobre “${q}” n${S.onde}`};
 }

 caixa.innerHTML = `<section class="hero band"><div class="wrap"><div><p class="kick">Lupa</p><h1>O que você quer saber?</h1>
  <form id="lp-form" role="search"><label for="lp-q">Assunto, pessoa, cidade ou empresa</label><div><input type="search" id="lp-q" placeholder="${S.ex}" autocomplete="off" enterkeyhint="search" maxlength="120"><button type="submit">Pesquisar</button></div></form><p class="lead" id="lp-lead">${S.lead}</p></div></div></section>
 <section class="s band"><div class="wrap">
  <div id="lp-inicio"><h2 class="lp-h">Comece por um assunto</h2><div class="chips" id="lp-sug"></div>
   <h2 class="lp-h">Para achar mais rápido</h2><ul class="lp-dicas"><li><b>Junte palavras</b> para fechar o assunto: ${MG ? "<i>Copasa tarifa</i>" : "<i>IPTU Nova Era</i>"} traz só o que fala das duas coisas.</li><li><b>Use aspas</b> para a expressão exata: ${MG ? "<i>“Serra do Curral”</i>" : "<i>“Nova Era”</i>"}.</li><li><b>Use o sinal de menos</b> para tirar um assunto: ${MG ? "<i>Vale -lítio</i>" : "<i>saúde -emenda</i>"}.</li><li><b>Escreva o nome de um ${MG ? "parlamentar" : "vereador"} e o assunto</b> para ver como a pessoa votou: ${MG ? "<i>Cleitinho reforma tributária</i>" : "<i>Tide IPTU</i>"}.</li></ul></div>
  <p id="lp-n" role="status"></p>
  <div id="lp-filtros" hidden><div class="chips" id="lp-tipos" role="group" aria-label="Tipo de informação"></div><div class="lp-sel"><label>Tópico<select id="lp-topico"></select></label><label>Período<select id="lp-periodo"><option value="">Qualquer data</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="365">Último ano</option></select></label></div></div>
  <div id="lp-res"></div>
  <p class="lp-fim"><button type="button" id="lp-comp" hidden>Compartilhar esta pesquisa</button></p><p id="lp-outro" hidden></p>
 </div></section>`;

 function mudar(t, historico) {
  t = t.trim().replace(/\s+/g, " "); if (t === q && B) return; q = t; tipo = "tudo"; topico = ""; periodo = $("lp-periodo").value = ""; quantos = PASSO;
  if (historico) try { history.replaceState(history.state, "", "#lupa" + (q ? "/" + encodeURIComponent(q) : "")); } catch {} /* dentro do claude.ai o endereço não muda */
  procurar();
 }
 let rolagem = 0, fila;
 function abrir() {
  const [aba, ...r] = location.hash.slice(1).split("/"); if (aba !== "lupa") return;
  montar();
  if (!$("lp-sug").children.length) $("lp-sug").innerHTML = S.sugestoes.filter(s => { const {sim} = ler(s); return I.some(x => sim.every(r => tem(r, x.n))); }).map(s => `<button type="button" class="chip">${esc(s)}</button>`).join("");
  let t = r.join("/"); try { t = decodeURIComponent(t); } catch {}
  if (t !== q || !B) { $("lp-q").value = t; mudar(t); } else if (rolagem) { const y = rolagem; setTimeout(() => scrollTo({top: y, behavior: "instant"}), 0); }
  rolagem = 0;
 }
 $("lp-q").addEventListener("input", e => { clearTimeout(fila); fila = setTimeout(() => mudar(e.target.value, true), 300); });
 $("lp-form").addEventListener("submit", e => { e.preventDefault(); clearTimeout(fila); mudar($("lp-q").value, true); if (!q) return; $("lp-q").blur(); $("lp-n").scrollIntoView({block: "start"}); });
 caixa.addEventListener("click", e => {
  const b = e.target.closest("button"), l = e.target.closest(".lp-ir"); if (l) rolagem = scrollY; if (!b) return;
  if (b.closest("#lp-sug")) { $("lp-q").value = b.textContent; mudar(b.textContent, true); $("lp-n").scrollIntoView({block: "center"}); }
  else if (b.id === "lp-denovo") { buscarCasas(faltam); desenhar(); }
  else if (b.matches(".lp-mais:not([data-t])")) { const n = quantos; quantos += PASSO; desenhar(); $("lp-res").querySelectorAll(".lp-item")[n]?.querySelector("a")?.focus({preventScroll: true}); }
  else if (b.dataset.t) { tipo = b.dataset.t; quantos = PASSO; desenhar(); if (b.matches(".lp-mais")) $("lp-n").scrollIntoView({block: "start"}); }
 });
 $("lp-topico").addEventListener("change", e => { topico = e.target.value; quantos = PASSO; desenhar(); });
 $("lp-periodo").addEventListener("change", e => { periodo = e.target.value; quantos = PASSO; desenhar(); });
 caixa.addEventListener("toggle", e => { const d = e.target, c = d.matches?.("details[data-n]") && d.lastElementChild; if (c && d.open && !c.firstChild) c.innerHTML = votosDe(mostrados[d.dataset.n]); }, true);
 addEventListener("hashchange", abrir);
 document.readyState === "complete" ? abrir() : addEventListener("load", abrir); /* depois de compartilhar.js dar o código de cada item */
})();
