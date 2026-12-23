/* Aba El Niño (pedida pelo André em 2026-12-23): o que o fenômeno muda na cidade ou no estado.
   Textos e números em elnino/dados.js, gerado por gerador/aba-elnino/gerar.mjs. Código igual nos 13 sites. */
(() => {
 const D = document.getElementById("elnino"); if (!D || typeof ELNINO === "undefined") return;
 const N = ELNINO, F = N.fontes;
 const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
 const link = k => `<a href="${esc(F[k][1])}" target="_blank" rel="noopener">${esc(F[k][0])}</a>`;
 const fontes = L => L?.length ? `<p class="src">Fonte${L.length > 1 ? "s" : ""}: ${L.map(link).join(" · ")}</p>` : "";
 const num = (v, c = 0) => v.toLocaleString("pt-BR", {minimumFractionDigits: c, maximumFractionDigits: c});
 const SELO = {P: ["and", "Provável"], T: ["pend", "Possível"], I: ["ini", "Incerto"]};
 const secao = (t, sub, corpo) => `<section class="s band"><div class="wrap"><h2 class="sec">${t}</h2>${sub ? `<p class="sub">${sub}</p>` : ""}${corpo}</div></section>`;
 const cartoes = L => `<div class="items">${L.map(x => `<div>${x.selo ? `<span class="st ${SELO[x.selo][0]}">${SELO[x.selo][1]}</span>` : ""}${x.quando ? `<p class="when">${esc(x.quando)}</p>` : ""}<h3>${esc(x.t)}</h3><p>${esc(x.p)}</p>${fontes(x.f)}</div>`).join("")}</div>`;
 const colunas = L => `<div class="cols">${L.map(x => `<div><h3>${esc(x.t)}</h3><p>${esc(x.p)}</p>${fontes(x.f)}</div>`).join("")}</div>`;

 function historico(){
  const H = N.historico; if (!H) return "";
  const mx = Math.max(H.media.chuva, ...H.anos.map(a => a.chuva));
  const linha = (r, v, c, dif) => `<div class="bar ${c}"><span>${r}</span><i style="width:${(v / mx * 100).toFixed(1)}%"></i><span>${num(v)} mm${dif == null ? "" : ` (${dif > 0 ? "+" : dif < 0 ? "−" : ""}${Math.abs(dif)}%)`}</span></div>`;
  return secao(`O que os El Niños fortes já fizeram ${esc(N.em)}`, esc(H.sub),
   `<div class="en-hist">${linha("Média", H.media.chuva, "media")}${H.anos.map(a => linha(esc(a.r), a.chuva, "", Math.round((a.chuva / H.media.chuva - 1) * 100))).join("")}</div>${colunas(H.leitura)}<p class="src">${esc(H.metodo)}</p>`);
 }

 const mxF = Math.max(...N.forca.map(x => x[1]));
 D.innerHTML = `<header class="hero band"><div class="wrap">
  <div><p class="kick">El Niño ${esc(N.em)}</p><h1>${esc(N.titulo)}</h1><p class="lead">${esc(N.lead)}</p></div>
  <div class="fig"><h2>A força do El Niño até o outono</h2><div class="bars">${N.forca.map(([r, v], i) => `<div class="bar"><span>${esc(r)}</span><i class="${i ? "" : "hi"}" style="width:${(v / mxF * 100).toFixed(1)}%"></i><span>+${num(v, 1)} °C</span></div>`).join("")}</div>
   <p class="src" style="margin:12px 0 0">${esc(N.forcaNota)} ${link("noaa")}</p></div>
 </div></header>
 <main>
  ${secao("Em números", "", `<div class="kpis">${N.numeros.map(k => `<div class="kpi"><b>${esc(k.n)}</b><span>${esc(k.t)}</span><p>${esc(k.p)}</p>${fontes(k.f)}</div>`).join("")}</div>`)}
  ${secao(`Como o El Niño chega ${esc(N.ate)}`, "", colunas(N.como))}
  ${N.regioes ? secao("O que muda em cada região", "Minas fica na divisa entre o Brasil que o El Niño encharca, no Sul, e o que ele seca, no Norte e no Nordeste.", cartoes(N.regioes)) : ""}
  ${secao(`O impacto ${esc(N.em)}`, "O selo mostra a confiança: provável, quando previsões e estudos apontam para o mesmo lado; possível, quando depende de outras condições; incerto, quando as fontes divergem.", cartoes(N.impactos))}
  ${secao("Mês a mês", "", cartoes(N.calendario))}
  ${historico()}
  ${secao(N.memoriaTitulo, "", cartoes(N.memoria))}
  ${secao(N.poderTitulo, "", cartoes(N.poder))}
  ${secao("O que perguntar às autoridades", "", `<ul class="en-perg">${N.perguntas.map(p => `<li>${esc(p)}</li>`).join("")}</ul>`)}
  ${secao("O que ainda está em aberto", "", colunas(N.aberto))}
  ${secao("Quem chamar", "", `<div class="kpis">${[["199", "Defesa Civil", "Rachadura na parede, terra se movendo, água subindo."], ["193", "Bombeiros", "Resgate, soterramento, enxurrada."], ["40199", "Alerta no celular", "Mande o CEP por SMS para receber de graça os avisos da Defesa Civil."]].map(([n, t, p]) => `<div class="kpi"><b>${n}</b><span>${t}</span><p>${p}</p></div>`).join("")}</div>`)}
  ${N.sites ? secao("O El Niño na sua cidade", "", `<div class="en-sites">${N.sites.map(([n, u]) => `<a class="chip" href="${esc(u)}">${esc(n)}</a>`).join("")}</div>`) : ""}
  ${secao("Fontes", `Atualizado em ${esc(N.data)}.`, `<ul class="en-fontes">${Object.keys(F).map(k => `<li>${link(k)}</li>`).join("")}</ul>`)}
 </main>`;
})();
