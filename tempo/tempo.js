/* Aba Previsão do tempo (pedida pelo André em 2026-12-22, nos dois observatórios; este arquivo é igual nos dois).
   A previsão vem do Open-Meteo na hora em que a pessoa abre a aba: não precisa de tarefa para atualizar.
   data-cidade na <div id="tempo">: "Lavras" fixa a cidade; "MG" deixa escolher entre os municípios de tempo/municipios.json. */
(() => {
 const caixa = document.getElementById("tempo"); if (!caixa) return;
 const MG = caixa.dataset.cidade === "MG", API = "https://api.open-meteo.com/v1/forecast?timezone=America%2FSao_Paulo";
 const INMET = "https://apiprevmet3.inmet.gov.br/avisos/ativos";
 /* [nome, latitude, longitude, código do IBGE] */
 const LAVRAS = ["Lavras", -21.248, -45.001, 3138203], BH = ["Belo Horizonte", -19.91, -43.927, 3106200];
 const REGIOES = [BH, ["Uberlândia", -18.914, -48.275, 3170206], ["Juiz de Fora", -21.759, -43.34, 3136702], ["Montes Claros", -16.728, -43.858, 3143302], ["Uberaba", -19.747, -47.938, 3170107], ["Governador Valadares", -18.855, -41.956, 3127701], ["Ipatinga", -19.47, -42.548, 3131307], ["Divinópolis", -20.145, -44.891, 3122306], ["Poços de Caldas", -21.78, -46.569, 3151800], LAVRAS, ["Teófilo Otoni", -17.86, -41.509, 3168606], ["Patos de Minas", -18.57, -46.501, 3148004]];
 const SITE = MG ? "https://andredpadua.github.io/observatorio-de-minas-gerais/" : "https://andredpadua.github.io/observatorio-da-politica-em-lavras/";
 const $ = id => document.getElementById(id);
 const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
 const link = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`;
 const graus = n => n == null ? "sem dado" : `${Math.round(n)}°`;
 const mm = n => n == null ? "sem dado" : n > 0 && n < 1 ? "menos de 1 mm" : `${Math.round(n)} mm`;
 const limpa = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
 const data = d => new Date(d + "T12:00:00");
 const semana = d => data(d).toLocaleDateString("pt-BR", {weekday: "long"});
 const diaMes = d => d.slice(8, 10) + "/" + d.slice(5, 7);
 const nomeDia = (d, i) => i === 0 ? "Hoje" : i === 1 ? "Amanhã" : semana(d)[0].toUpperCase() + semana(d).slice(1);

 /* códigos de tempo da OMM: [texto, desenho] */
 const COD = c => c === 0 ? ["Céu limpo", "sol"] : c === 1 ? ["Poucas nuvens", "sol"] : c === 2 ? ["Sol entre nuvens", "parcial"] : c === 3 ? ["Nublado", "nuvem"] : c === 45 || c === 48 ? ["Neblina", "neblina"]
  : c >= 51 && c <= 57 ? ["Garoa", "garoa"] : c === 61 || c === 80 ? ["Chuva fraca", "garoa"] : c === 63 || c === 81 ? ["Chuva", "chuva"] : c === 65 || c === 82 ? ["Chuva forte", "chuva"] : c === 66 || c === 67 ? ["Chuva gelada", "chuva"]
  : (c >= 71 && c <= 77) || c === 85 || c === 86 ? ["Neve ou granizo miúdo", "garoa"] : c === 96 || c === 99 ? ["Temporal com granizo", "raio"] : c >= 95 ? ["Temporal com raios", "raio"] : ["Sem dado", "nuvem"];
 const NUVEM = '<path d="M17 44a10 10 0 0 1 .8-20A15 15 0 0 1 46 27a9 9 0 0 1 1 17z" fill="var(--t-nuvem)"/>', gotas = (n, c) => [20, 32, 44].slice(0, n).map((x, i) => `<path d="M${x} ${49 + i % 2 * 3}l-3 8" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`).join("");
 const SOL = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--t-sol)"/>` + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M${x} ${y - r - 4}v-6" transform="rotate(${a} ${x} ${y})" stroke="var(--t-sol)" stroke-width="4" stroke-linecap="round"/>`).join("");
 const LUA = '<path d="M42 40A19 19 0 1 1 28 12a16 16 0 0 0 14 28z" fill="var(--t-sol)"/>';
 const DES = {sol: SOL(32, 32, 13), noite: LUA, parcial: SOL(42, 20, 9) + NUVEM, nuvem: NUVEM, garoa: NUVEM + gotas(2, "var(--t-agua)"), chuva: NUVEM + gotas(3, "var(--t-agua)"),
  neblina: '<path d="M12 22h40M8 32h44M14 42h38" stroke="var(--t-nuvem)" stroke-width="5" stroke-linecap="round"/>', raio: NUVEM + '<path d="M34 40l-9 13h8l-3 10 11-14h-8l4-9z" fill="var(--t-sol)"/>'};
 const icone = (c, noite) => { const d = COD(c)[1]; return `<svg class="t-ic" viewBox="0 0 64 64" aria-hidden="true">${DES[noite && d === "sol" ? "noite" : d]}</svg>`; };

 let cidade = LAVRAS, municipios = null, oficiais = null, feito = 0, pedido = 0;
 const chega = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); try { const r = await fetch(u, {signal: c.signal}); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } };

 function base() {
  caixa.innerHTML = `
  <section class="hero band"><div class="wrap">
   <div><p class="kick">Previsão do tempo · <span id="t-cid"></span></p><h1 id="t-agora">Carregando a previsão…</h1><p class="lead" id="t-resumo"></p><p class="src" id="t-hora" role="status"></p></div>
   <div class="fig" id="t-fig" hidden><h2>Próximas horas</h2><div class="t-horas" id="t-horas" tabindex="0" role="region" aria-label="Próximas horas"></div></div>
  </div></section>
  ${MG ? `<section class="s band"><div class="wrap"><h2 class="sec">Escolha a sua cidade</h2><form class="t-busca" id="t-form"><label for="t-q">Escreva o nome de qualquer município de Minas</label><div><input type="search" id="t-q" list="t-lista" autocomplete="off" enterkeyhint="search"><button type="submit" class="chip">Ver previsão</button></div><datalist id="t-lista"></datalist><p class="src" id="t-erro" role="alert"></p></form></div></section>` : ""}
  <section class="s band"><div class="wrap"><h2 class="sec">Próximos 7 dias</h2><p class="sub" id="t-semana"></p><div id="t-oficiais"></div><div id="t-avisos"></div><ul class="t-dias" id="t-dias"></ul></div></section>
  ${MG ? `<section class="s band"><div class="wrap"><h2 class="sec">Como fica pelo estado</h2><p class="sub">Toque numa cidade para ver a previsão completa dela.</p><div class="t-estado" id="t-estado"></div><div id="t-avisosmg"></div></div></section>` : ""}
  <section class="s band"><div class="wrap"><h2 class="sec">Se a chuva apertar</h2><div class="cols" style="margin-top:18px">
   <div><h3>Alertas no celular</h3><p>Mande um SMS com o CEP da sua casa para <b>40199</b>. É de graça, e a Defesa Civil avisa quando houver risco na sua região.</p></div>
   <div><h3>Emergência</h3><p>Defesa Civil: <b>199</b>. Bombeiros: <b>193</b>. Saia de casa se aparecerem rachaduras ou se o barranco começar a ceder.</p></div>
   <div><h3>Avisos oficiais</h3><p>Esta previsão é feita por computador e pode errar. Os avisos de perigo que valem são os do ${link("https://alertas2.inmet.gov.br/", "Instituto Nacional de Meteorologia")} e os da Defesa Civil.</p></div>
  </div><p class="src" style="margin-top:22px">Fonte da previsão: ${link("https://open-meteo.com/", "Open-Meteo")} (licença CC BY 4.0), que combina os modelos de vários serviços meteorológicos. Avisos: Inmet. Textos e atenção para chuva e vento: cálculo nosso a partir desses números.</p></div></section>`;
  $("t-form")?.addEventListener("submit", e => { e.preventDefault(); escolher($("t-q").value); });
  $("t-q")?.addEventListener("focus", lista, {once: true});
  $("t-estado")?.addEventListener("click", e => { const b = e.target.closest("button"); if (b) trocar(REGIOES[b.dataset.i]); });
 }
 async function lista() {
  if (municipios) return municipios;
  const m = await chega("tempo/municipios.json"); $("t-lista").innerHTML = m.map(x => `<option value="${esc(x[0])}">`).join(""); return municipios = m;
 }
 async function escolher(nome) {
  const q = limpa(nome), erro = $("t-erro"); erro.textContent = ""; if (!q) return;
  try {
   const M = await lista(), c = M.find(x => limpa(x[0]) === q) || M.find(x => limpa(x[0]).startsWith(q)) || M.find(x => limpa(x[0]).includes(q));
   if (c) { $("t-q").value = c[0]; trocar(c); } else erro.textContent = "Não achei esse município em Minas. Confira o nome.";
  } catch { erro.textContent = "A lista de cidades não carregou. Tente de novo."; }
 }
 function trocar(c) { cidade = c; try { localStorage.setItem("tempo-cidade", JSON.stringify(c)); } catch {} previsao(); scrollTo({top: Math.max(0, caixa.getBoundingClientRect().top + scrollY - 80)}); }

 /* atenção: 50 mm ou mais num dia, ou rajada de 60 km/h ou mais (faixas em que o Inmet costuma emitir aviso) */
 function avisos(D) {
  return D.time.map((d, i) => { const c = D.precipitation_sum[i], v = D.wind_gusts_10m_max[i], f = [c >= 50 && `chuva forte, com ${mm(c)} previstos`, v >= 60 && `rajadas de vento de até ${Math.round(v)} km/h`].filter(Boolean); return f.length ? `<li><b>${nomeDia(d, i)}, ${diaMes(d)}:</b> ${f.join(" e ")}.</li>` : ""; }).join("");
 }
 /* avisos oficiais do Inmet que valem para a cidade (geocodes = códigos do IBGE) e, no site de Minas, para o estado */
 const quando = a => { const f = t => `${diaMes(t)}, ${t.slice(11, 16).replace(":", "h")}`; return a.inicio && a.fim ? `De ${f(a.inicio)} até ${f(a.fim)}` : ""; };
 const codigos = a => String(a.geocodes || "").split(",").map(x => x.trim());
 const lista1 = x => Array.isArray(x) ? x.join(" ") : String(x || "");
 const GRAU = s => /grande/i.test(s) ? "grande" : /potencial/i.test(s) ? "potencial" : "perigo";
 const aviso = (a, onde) => `<li class="${GRAU(a.severidade)}"><b>${esc(a.descricao)}: ${esc(String(a.severidade || "").toLowerCase())}</b><span>${quando(a)}${onde}</span>${a.riscos ? `<span>${esc(lista1(a.riscos))}</span>` : ""}</li>`;
 function mostrarOficiais() {
  if (!oficiais) return;
  const V = oficiais.filter(a => !a.encerrado), c = String(cidade[3]), L = V.filter(a => codigos(a).includes(c));
  $("t-oficiais").innerHTML = L.length ? `<div class="t-aviso"><h3>Aviso oficial do Inmet para ${esc(cidade[0])}</h3><ul class="t-lav">${L.map(a => aviso(a, "")).join("")}</ul></div>` : `<p class="t-sem">Nenhum aviso de perigo do Inmet valendo para ${esc(cidade[0])} agora.</p>`;
  if (!MG) return;
  const E = V.map(a => [a, codigos(a).filter(x => x.startsWith("31")).length]).filter(x => x[1]);
  $("t-avisosmg").innerHTML = `<h3 class="t-h3">Avisos oficiais do Inmet em Minas</h3>` + (E.length ? `<ul class="t-lav solto">${E.map(([a, n]) => aviso(a, ` · ${n} ${n === 1 ? "município mineiro" : "municípios mineiros"}`)).join("")}</ul>` : `<p>Nenhum aviso valendo para Minas agora.</p>`);
 }
 async function avisosInmet() {
  try { const R = await chega(INMET); oficiais = [...(R.hoje || []), ...(R.futuro || [])]; mostrarOficiais(); }
  catch { oficiais = null; $("t-oficiais").innerHTML = `<p class="t-sem">Os avisos do Inmet não carregaram. ${link("https://alertas2.inmet.gov.br/", "Veja no site do Inmet")}.</p>`; if (MG) $("t-avisosmg").innerHTML = ""; }
 }
 async function previsao() {
  const n = ++pedido, [nome, lat, lon] = cidade; $("t-cid").textContent = nome; mostrarOficiais();
  try {
   const R = await chega(`${API}&latitude=${lat}&longitude=${lon}&forecast_days=7&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max,uv_index_max`);
   if (n !== pedido) return;
   const C = R.current, H = R.hourly, D = R.daily; feito = Date.now();
   $("t-agora").innerHTML = `${icone(C.weather_code, !C.is_day)}<span>${graus(C.temperature_2m)} <small>${COD(C.weather_code)[0]}</small></span>`;
   const p = D.precipitation_probability_max[0];
   $("t-resumo").textContent = `Hoje faz de ${graus(D.temperature_2m_min[0])} a ${graus(D.temperature_2m_max[0])}. ${p == null ? "" : p < 20 ? "Quase sem chance de chuva." : `Chance de chuva de ${p}%, com ${mm(D.precipitation_sum[0])} no dia.`} Sensação de ${graus(C.apparent_temperature)}, umidade de ${Math.round(C.relative_humidity_2m)}% e vento de ${Math.round(C.wind_speed_10m)} km/h.${D.uv_index_max[0] >= 8 ? " Sol muito forte: use protetor." : ""}`;
   $("t-hora").textContent = `Situação das ${C.time.slice(11, 16).replace(":", "h")}, horário de Brasília. A página busca a previsão nova quando você abre.`;
   const i0 = Math.max(0, H.time.findIndex(t => t > C.time)), I = Array.from({length: 8}, (_, k) => i0 + k * 3).filter(i => i < H.time.length);
   $("t-horas").innerHTML = I.map(i => `<div><b>${+H.time[i].slice(11, 13)}h</b>${icone(H.weather_code[i], !H.is_day[i])}<span class="t-sr">${COD(H.weather_code[i])[0]}, </span><strong>${graus(H.temperature_2m[i])}</strong><span>${H.precipitation_probability[i] ?? "–"}%<span class="t-sr"> de chance de chuva</span></span></div>`).join("");
   $("t-fig").hidden = false;
   const chuva = D.precipitation_sum.reduce((a, b) => a + (b || 0), 0), molha = D.time.map((d, i) => [d, i, D.precipitation_sum[i] || 0]).sort((a, b) => b[2] - a[2])[0];
   $("t-semana").textContent = chuva < 1 ? "Semana praticamente sem chuva." : `São ${mm(chuva)} de chuva previstos na semana. O dia mais chuvoso deve ser ${molha[1] < 2 ? nomeDia(molha[0], molha[1]).toLowerCase() : semana(molha[0])}, com ${mm(molha[2])}.`;
   const A = avisos(D); $("t-avisos").innerHTML = A ? `<div class="t-aviso"><h3>Atenção nesta semana</h3><ul>${A}</ul><p class="src">Cálculo nosso com a previsão, não é aviso oficial.</p></div>` : "";
   $("t-dias").innerHTML = D.time.map((d, i) => `<li>${icone(D.weather_code[i])}<div><b>${nomeDia(d, i)} <small>${diaMes(d)}</small></b><span>${COD(D.weather_code[i])[0]}</span></div><div class="t-temp"><b>${graus(D.temperature_2m_max[i])}</b> <span>${graus(D.temperature_2m_min[i])}</span><span class="t-sr"> (máxima e mínima)</span></div><div class="t-chuva"><span>Chuva: ${D.precipitation_probability_max[i] ?? "–"}%</span><i><i style="width:${D.precipitation_probability_max[i] ?? 0}%"></i></i><small>${mm(D.precipitation_sum[i])}</small></div></li>`).join("");
  } catch (e) {
   if (n !== pedido) return; feito = 0;
   $("t-agora").textContent = "A previsão não carregou"; $("t-fig").hidden = true; for (const x of ["t-dias", "t-avisos"]) $(x).innerHTML = ""; $("t-semana").textContent = ""; $("t-hora").textContent = "";
   $("t-resumo").innerHTML = `${location.hostname.endsWith("github.io") ? "Atualize a página para tentar de novo" : link(SITE + "#tempo", "Abra esta parte no site")} ou veja a previsão do ${link("https://portal.inmet.gov.br/", "Inmet")}.`;
  }
 }
 async function estado() {
  if (!MG) return;
  try {
   const L = await chega(`${API}&latitude=${REGIOES.map(x => x[1])}&longitude=${REGIOES.map(x => x[2])}&forecast_days=1&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max`);
   $("t-estado").innerHTML = L.map((x, i) => { const D = x.daily; return `<button type="button" data-i="${i}">${icone(D.weather_code[0])}<span><b>${esc(REGIOES[i][0])}</b><span>${COD(D.weather_code[0])[0]}</span><span>${graus(D.temperature_2m_min[0])} a ${graus(D.temperature_2m_max[0])} · chuva ${D.precipitation_probability_max[0] ?? "–"}%</span></span></button>`; }).join("");
  } catch { $("t-estado").innerHTML = `<p class="src">O quadro do estado não carregou.</p>`; }
 }
 function abrir() {
  if (location.hash.split("/")[0] !== "#tempo" || Date.now() - feito < 30 * 60e3) return;
  if (!$("t-cid")) { if (MG) { cidade = BH; try { const g = JSON.parse(localStorage.getItem("tempo-cidade")); if (Array.isArray(g) && isFinite(g[3]) && typeof g[0] === "string" && isFinite(g[1]) && isFinite(g[2])) cidade = [g[0], +g[1], +g[2], +g[3]]; } catch {} } base(); }
  previsao(); estado(); avisosInmet();
 }
 addEventListener("hashchange", abrir); document.addEventListener("visibilitychange", () => { if (!document.hidden) abrir(); }); abrir();
})();
