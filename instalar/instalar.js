/* Aba "Instale no celular" (pedida pelo André em 2026-12-22, nos dois observatórios; este arquivo é igual nos dois):
   passo a passo ilustrado para pôr o site como aplicativo na tela do iPhone e do Android. data-site diz qual é o site. */
(() => {
 const caixa = document.getElementById("instalar"); if (!caixa) return;
 const BASE = "https://andredpadua.github.io/", MG = {url: BASE + "observatorio-de-minas-gerais/", app: "Minas", nome: "Observatório da Política Mineira"}, LAVRAS = {url: BASE + "observatorio-da-politica-em-lavras/", app: "Lavras", nome: "Observatório da Política em Lavras"};
 const [S, OUTRO] = caixa.dataset.site === "mg" ? [MG, LAVRAS] : [LAVRAS, MG];
 const $ = id => document.getElementById(id), UA = navigator.userAgent;
 const IPHONE = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), ANDROID = /Android/.test(UA);
 const DENTRO = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview/.test(UA); /* navegador embutido nas redes não instala */
 const INSTALADO = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

 /* ---------- desenhos das telas ---------- */
 const t = (x, y, s, o = "") => `<text x="${x}" y="${y}" ${o}>${s}</text>`;
 const r = (x, y, w, h, rx, f, o = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${o}/>`;
 const marca = (x, y, w, h, rx) => r(x, y, w, h, rx, "none", `stroke="#d1261b" stroke-width="4"`);
 const icone = (x, y, l) => `<image href="icon-192.png" x="${x}" y="${y}" width="${l}" height="${l}" clip-path="inset(0 round ${l * .22}px)"/>`;
 const pontos = (x, y, de) => [-6, 0, 6].map(d => `<circle cx="${x + (de ? 0 : d)}" cy="${y + (de ? d : 0)}" r="2.3" fill="#222"/>`).join("");
 const setaCima = (x, y, c = "#222") => `<path d="M${x} ${y + 4}v-13m-4.5 4.5 4.5-4.5 4.5 4.5M${x - 4} ${y - 1}h-3.500v11h15v-11h-3.500" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
 const pagina = y => r(24, y, 212, 58, 6, "#7a1f2b") + r(34, y + 14, 130, 9, 4, "#fff") + r(34, y + 32, 90, 7, 3, "#fff", 'opacity=".7"') + [0, 1, 2].map(i => r(24, y + 72 + i * 18, [212, 190, 150][i], 8, 4, "#d9cfc4")).join("");
 const ende = (x, y, w) => r(x, y, w, 32, 16, "#e9e9ee") + t(x + w / 2, y + 21, "andredpadua.github.io", `text-anchor="middle" font-size="12.500"`);
 /* corpo do celular: parte de baixo (iPhone) ou de cima (Android) */
 const tela = (alt, dentro, fundo = "#fff") => `<svg viewBox="0 0 260 300" role="img" aria-label="${alt}" font-family="Libre Franklin,system-ui,sans-serif" font-size="13" fill="#222">${r(4, 4, 252, 292, 26, "#1d1510", `stroke="#6b5a4c" stroke-width="2"`)}${r(12, 12, 236, 276, 19, fundo)}${dentro}</svg>`;
 const linha = (y, s, ic = "") => t(34, y + 21, s) + ic + `<path d="M24 ${y + 33}h212" stroke="#e3e3e8"/>`;
 const mais = (x, y) => r(x - 7, y - 7, 14, 14, 3.5, "none", `stroke="#222" stroke-width="1.6"`) + `<path d="M${x - 3.5} ${y}h7m-3.500-3.500v7" stroke="#222" stroke-width="1.6" stroke-linecap="round"/>`;
 const inicio = f => tela(`Tela do celular com o ícone ${S.app}`, [0, 1, 2, 3, 6, 7].map(n => { return r(30 + n % 4 * 53, 34 + (n / 4 | 0) * 84, 42, 42, f, ["#9db8d6", "#a9cdb0", "#e2c08f", "#c9aed8"][n % 4], 'opacity=".75"'); }).join("") + r(36, 102, 76, 84, 12, "#fff") + icone(51, 108, 46) + t(74, 172, S.app.split(" ")[0], `text-anchor="middle" font-size="11.500" font-weight="700"`) + t(74, 184, S.app.split(" ")[1], `text-anchor="middle" font-size="11.500" font-weight="700"`) + marca(32, 100, 84, 90, 14), "#e8eef5");

 const barraIos = (extra = "") => ende(58, 244, 144) + r(20, 244, 32, 32, 16, "#e9e9ee") + `<path d="M39 253l-6 7 6 7" fill="none" stroke="#222" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` + r(208, 244, 32, 32, 16, "#e9e9ee") + pontos(224, 260) + extra;
 const IOS = [
  ["Abra o site no Safari", `<p>O Safari é o navegador do iPhone, com o ícone de bússola azul. Digite ou cole o endereço do site.</p>`, tela("Safari do iPhone com o endereço do site embaixo", pagina(34) + barraIos(marca(55, 241, 150, 38, 19)))],
  ["Toque nos três pontinhos e em “Compartilhar”", `<p>Os três pontinhos ficam ao lado do endereço.</p><p>Se o seu iPhone já mostra o quadrado com a seta para cima <svg class="in-seta" viewBox="0 0 24 24" role="img" aria-label="ícone de compartilhar"><path d="M12 15V3M7.500 7 12 2.800 16.500 7M8 10H5v11h14V10h-3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>, toque direto nele.</p>`, tela("Menu do Safari com a opção Compartilhar marcada", pagina(34) + r(96, 122, 144, 112, 16, "#fff", `stroke="#cfcfd6"`) + setaCima(116, 146) + t(134, 151, "Compartilhar", `font-weight="700"`) + r(134, 174, 80, 8, 4, "#d9d9df") + r(134, 206, 64, 8, 4, "#d9d9df") + barraIos(marca(205, 241, 38, 38, 19) + marca(101, 128, 134, 32, 10)))],
  ["Escolha “Adicionar à Tela de Início”", `<p>Role a lista para baixo até achar essa opção.</p><p>Não apareceu? No fim da lista, toque em “Editar Ações” e ative a opção ali.</p>`, tela("Lista de opções com Adicionar à Tela de Início marcada", r(12, 50, 236, 238, 19, "#f4f4f8") + icone(26, 64, 36) + t(72, 80, S.app, `font-weight="700"`) + t(72, 96, "andredpadua.github.io", `font-size="11.500" fill="#666"`) + r(18, 116, 224, 160, 14, "#fff") + linha(120, "Copiar") + linha(156, "Adicionar aos Favoritos") + linha(192, "Adicionar à Tela de Início", mais(222, 208)) + r(34, 246, 110, 8, 4, "#d9d9df") + marca(18, 192, 224, 34, 8), "#b9b9c2")],
  ["Confirme em “Adicionar”", `<p>Se aparecer a chave “Abrir como App da Web”, deixe ligada (verde). É ela que faz o site abrir como aplicativo.</p>`, tela("Tela de confirmação com o botão Adicionar marcado", t(26, 42, "Cancelar", `fill="#0a62d0"`) + t(232, 42, "Adicionar", `fill="#0a62d0" font-weight="700" text-anchor="end"`) + r(22, 68, 216, 66, 12, "#fff") + icone(32, 78, 46) + t(90, 98, S.app, `font-weight="700"`) + t(90, 116, "andredpadua.github.io", `font-size="11.500" fill="#666"`) + r(22, 150, 216, 46, 12, "#fff") + t(32, 178, "Abrir como App da Web") + r(192, 162, 38, 23, 11.5, "#34a853") + `<circle cx="218.500" cy="173.500" r="9.500" fill="#fff"/>` + marca(162, 24, 78, 28, 9), "#f0f0f5")],
  ["Pronto! O ícone está na tela", `<p>Toque nele e o observatório abre em tela cheia, como qualquer aplicativo.</p>`, inicio(10)]
 ];
 const barraAnd = (extra = "") => ende(24, 26, 176) + pontos(224, 42, true) + extra;
 const DROID = [
  ["Abra o site no Chrome", `<p>O Chrome é o navegador com o círculo vermelho, amarelo, verde e azul. Digite ou cole o endereço do site.</p>`, tela("Chrome do Android com o endereço do site em cima", pagina(80) + barraAnd(marca(21, 23, 182, 38, 19)))],
  ["Toque nos três pontinhos", `<p>Eles ficam em pé, à direita do endereço.</p>`, tela("Chrome com o botão de três pontinhos marcado", pagina(80) + barraAnd(marca(206, 24, 36, 36, 18)))],
  ["Escolha “Instalar e criar atalho”", `<p>O nome muda conforme a versão do Chrome. Também pode ser “Instalar app” ou “Adicionar à tela inicial”.</p>`, tela("Menu do Chrome com Instalar e criar atalho marcado", pagina(80) + r(54, 22, 188, 246, 10, "#fff", `stroke="#cfcfd6"`) + [44, 78, 112, 216, 246].map((y, i) => r(70, y, [100, 70, 120, 90, 110][i], 8, 4, "#d9d9df")).join("") + t(70, 166, "Instalar e criar atalho", `font-weight="700"`) + marca(58, 143, 180, 38, 9))],
  ["Toque em “Instalar”", `<p>O celular mostra o ícone e o nome do aplicativo. Confirme e espere alguns segundos.</p>`, tela("Janela de confirmação com o botão Instalar marcado", r(24, 70, 212, 160, 20, "#fff") + t(40, 100, "Instalar app", `font-size="16" font-weight="700"`) + icone(40, 116, 44) + t(94, 134, S.app, `font-weight="700"`) + t(94, 151, "andredpadua.github.io", `font-size="11.500" fill="#666"`) + t(98, 206, "Cancelar", `fill="#0a62d0"`) + t(172, 206, "Instalar", `fill="#0a62d0" font-weight="700"`) + marca(162, 187, 66, 30, 12), "#8d8d95")],
  ["Pronto! O ícone está na tela", `<p>Se ele não aparecer na tela inicial, procure na lista de aplicativos. Segure o ícone e arraste para a tela.</p>`, inicio(21)]
 ];
 const passos = P => `<ol class="in-passos">${P.map(([h, p, d], i) => `<li>${d}<div><h3><span class="in-n" aria-hidden="true">${i + 1}</span>${h}</h3>${p}</div></li>`).join("")}</ol>`;
 const parte = (id, h, sub, P, fim) => `<section class="s band" id="${id}"><div class="wrap"><h2 class="sec">${h}</h2><p class="sub">${sub}</p>${passos(P)}<p class="in-dica">${fim}</p></div></section>`;
 const iphone = parte("in-iphone", "No iPhone", "São cinco passos, pelo Safari. O que você deve tocar está marcado em vermelho.", IOS, "<b>Usa o Chrome no iPhone?</b> Também dá, a partir do iOS 16.4: toque no botão de compartilhar, no canto do endereço, e siga do passo 3 em diante.");
 const android = parte("in-android", "No Android", "São cinco passos, pelo Chrome. O que você deve tocar está marcado em vermelho.", DROID, "<b>Usa o navegador da Samsung?</b> Toque no ícone de instalar que aparece na barra do navegador. Se ele não aparecer, abra o site no Chrome.");

 const aviso = INSTALADO ? `<p class="in-aviso"><b>Você já está usando o aplicativo.</b> Se quiser, mande este passo a passo para outra pessoa pelo botão Compartilhar.</p>`
  : DENTRO ? `<p class="in-aviso"><b>Você abriu o site por dentro de uma rede social, e por aqui não dá para instalar.</b> Toque nos três pontinhos da tela e escolha abrir no navegador, ou copie o endereço abaixo e cole no ${IPHONE ? "Safari" : "Chrome"}.</p>` : "";
 const perguntas = [
  ["Preciso pagar ou criar conta?", "Não. É de graça, não passa pela loja de aplicativos e não pede senha nem cadastro."],
  ["Ele se atualiza sozinho?", "Sim. Com internet, ele abre sempre a versão mais nova do site. Sem internet, mostra a última que você abriu."],
  ["Ocupa muito espaço?", "Não. É o próprio site com um ícone na tela, e as notícias continuam na internet."],
  ["A opção de instalar não aparece. E agora?", "Confira se você está no Safari (iPhone) ou no Chrome (Android), e não dentro do Instagram, do Facebook ou do TikTok. No Android, saia da guia anônima e atualize o Chrome."],
  ["Como tiro do celular?", "Segure o dedo no ícone e escolha apagar, remover ou desinstalar. O site continua funcionando no navegador."],
  ["Posso ter os dois observatórios?", `Pode. Cada um vira um ícone separado. Abra o <a href="${OUTRO.url}#instalar">${OUTRO.nome}</a> e repita os passos.`]
 ];
 caixa.innerHTML = `<section class="hero band"><div class="wrap"><div><p class="kick">Instale no celular</p><h1>Transforme este site em aplicativo</h1><p class="lead">O ${S.nome} fica na tela do seu celular, com ícone próprio. É de graça e leva cerca de um minuto.</p><div class="in-bts"><button type="button" id="in-agora" hidden>Instalar agora</button><button type="button" data-go="in-iphone">Tenho iPhone</button><button type="button" data-go="in-android">Tenho Android</button></div></div></div></section>
 <section class="s band"><div class="wrap">${aviso}<h2 class="in-h">Endereço do site</h2><p class="sub">Está no computador ou em outro aplicativo? Abra este endereço no navegador do celular.</p><div class="in-end"><input id="in-url" type="text" readonly aria-label="Endereço do site" value="${S.url}"><button type="button" id="in-copia">Copiar endereço</button></div><p id="in-ok" class="src" role="status"></p></div></section>
 ${ANDROID ? android + iphone : iphone + android}
 <section class="s band"><div class="wrap"><h2 class="sec">Dúvidas comuns</h2><div class="in-faq">${perguntas.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></div></section>`;

 $("in-copia").addEventListener("click", async () => {
  const i = $("in-url"); let ok = true;
  try { await navigator.clipboard.writeText(S.url); } catch { i.focus(); i.select(); ok = document.execCommand("copy"); }
  $("in-ok").textContent = ok ? `Endereço copiado. Agora cole no ${ANDROID ? "Chrome" : IPHONE ? "Safari" : "navegador do celular"}.` : "Segure o dedo no endereço e toque em Copiar.";
 });
 /* onde o navegador permite (Chrome, Edge, Samsung), um botão abre direto a janela de instalação */
 let pedido; const agora = $("in-agora");
 addEventListener("beforeinstallprompt", ev => { ev.preventDefault(); pedido = ev; agora.hidden = false; });
 agora.addEventListener("click", async () => { const p = pedido; if (!p) return; pedido = null; agora.hidden = true; await p.prompt(); });
 addEventListener("appinstalled", () => { pedido = null; agora.hidden = true; });
})();
/* Aviso na primeira visita: existe um passo a passo para transformar o site em aplicativo (pedido do André em 2026-12-23). Aparece uma vez por site. */
(() => {
 const CHAVE = "aviso-app" + location.pathname.replace(/index\.html$/, "");
 if (!document.getElementById("instalar") || navigator.standalone === true || matchMedia("(display-mode: standalone)").matches) return;
 try { if (localStorage.getItem(CHAVE)) return; } catch { return; }
 setTimeout(() => {
  try { localStorage.setItem(CHAVE, "1"); } catch {}
  if (location.hash.startsWith("#instalar")) return;
  const a = document.createElement("aside"); a.id = "aviso-app"; a.setAttribute("aria-label", "Transforme este site em aplicativo");
  a.innerHTML = `<img src="icon-192.png" alt="" width="56" height="56"><p><b>Transforme este site em aplicativo no seu celular.</b> O passo a passo está no tópico “Instale no celular”.</p><div><a href="#instalar">Ver como</a><button type="button">Agora não</button></div>`;
  const fecha = () => a.remove();
  a.querySelector("button").addEventListener("click", fecha); a.querySelector("a").addEventListener("click", fecha);
  document.body.append(a);
 }, 1200);
})();
