#!/usr/bin/env python3
"""Cria a prévia de cada informação que não é notícia: noticias/topicos/<aba>/<código>/index.html e a imagem (previa.jpg).

Uso: python3 noticias/topicos.py     (depois do gerar.py; precisa do Pillow, do playwright e do Chrome, ou de outro Chromium indicado em CHROME)
O mesmo arquivo serve a todos os observatórios. Quem roda é o GitHub Actions (.github/workflows/noticias.yml). Não editar as páginas à mão.

Número, tabela, perfil, promessa, secretaria etc. só existem depois que o site monta a página. Por isso o programa abre o index.html num
navegador, passa por todas as abas e lê os itens que têm botão Compartilhar (compartilhar/compartilhar.js dá o título e o código de cada um).
A página criada serve ao WhatsApp e às redes, que leem dela o título e a imagem; a pessoa que toca no link vai direto ao item, em #aba/código.
Cada aba também tem uma página, usada no item que ainda não tem a dele e no que muda de hora em hora (previsão do tempo, comentários, Lupa).
Item que sai do site perde o texto e a imagem, mas o endereço continua levando à aba.
  topicos/enderecos.json   aba/código -> marca do conteúdo: diz ao botão quais páginas existem e, ao programa, quais imagens refazer
"""
import functools, html, http.server, json, os, re, threading
from PIL import Image, ImageDraw, ImageOps
from playwright.sync_api import sync_playwright
from gerar import AQUI, C, NOME, RAIZ, SITE, corta, esc, fonte, gravar, limpo, quebrar, resumo_js

PASTA = AQUI / "topicos"
VISUAL = 1                       # aumentar para refazer todas as imagens
AO_VIVO = {"tempo", "comentarios", "lupa"}   # o conteúdo chega na hora em que a pessoa abre: vale a página da aba

LER = r"""async () => {
 const espera = ms => new Promise(r => setTimeout(r, ms)), botoes = () => document.querySelectorAll(".cc-bt").length;
 const abas = [...document.querySelectorAll(".div[id]")].map(d => [d.id, (document.getElementById("t-" + d.id)?.textContent || "").replace(/\s+/g, " ").trim()]).filter(a => a[1]);
 for (const [aba] of abas) {              // algumas abas só se montam quando abertas
  location.hash = aba;
  for (let n = -1, iguais = 0, v = 0; iguais < 4 && v < 100; v++) { await espera(80); const m = botoes(); iguais = m === n ? iguais + 1 : 0; n = m; }
 }
 const texto = e => {                     // como textContent, mas sem colar uma linha na outra
  if (!e) return "";
  const c = e.cloneNode(true); c.querySelectorAll("button, .cc-acoes, .ct-par, svg, script, style, figure, details, input").forEach(x => x.remove());
  c.querySelectorAll("dt").forEach(x => { if (!/[.:?!]\s*$/.test(x.textContent)) x.append(":"); });
  c.querySelectorAll("*").forEach(x => { if (/^(P|LI|H\d|TR|TD|DD|DIV|UL)$/.test(x.tagName)) { x.before("\u0001"); x.after("\u0001"); } else if (!/^(A|B|I|EM|STRONG|MARK)$/.test(x.tagName)) { x.before(" "); x.after(" "); } });
  return c.textContent.replace(/[\u2190-\u2bff]/g, " ").replace(/\s+/g, " ").replace(/^[\s\u0001]+|[\s\u0001]+$/g, "").replace(/([.:;!?·])?\s*\u0001[\s\u0001]*/g, (m, p) => p ? p + " " : " · ").replace(/ ([.,;:!?)])/g, "$1").replace(/\( /g, "(").trim();
 };
 /* tira do texto o que o título já diz, sem ligar para espaço e pontuação */
 const semTitulo = (t, s) => {
  const so = x => [...x.matchAll(/[\p{L}\p{N}]/gu)], T = so(t), a = T.map(m => m[0]).join(""), b = so(s).map(m => m[0]).join(""), i = b ? a.indexOf(b) : -1;
  if (i < 0 || i > 60) return t;
  const antes = t.slice(0, T[i].index).replace(/[\s·:+−-]+$/, ""), ult = T[i + b.length - 1], depois = t.slice(ult.index + ult[0].length).replace(/^[^\p{L}\p{N}“"(+−]+/u, "");
  return [antes, depois].filter(Boolean).join(" · ");
 };
 const itens = {};
 for (const b of document.querySelectorAll(".cc-bt")) {
  const x = b._item, e = b.closest("[data-cod]"); if (!x?.cod || !e || e.dataset.cod !== x.cod || b.closest("#lupa")) continue;
  const secao = e.closest("section"), h2 = secao?.querySelector("h2"), dono = e.closest("article");
  let titulo = x.titulo, rotulo = "", t;
  if (e.matches("h2")) t = texto(secao.querySelector(".sub")) || texto(e.nextElementSibling);
  else if (e.matches(".fig")) t = [...e.querySelectorAll("li, .bar, p")].filter(n => !n.parentElement.closest("li")).slice(0, 6).map(texto).join(" · ") || texto(e).replace(texto(e.querySelector("h2")), "");
  else if (x.cod === "topo") t = texto(e.querySelector(".lead"));
  else if (e.matches("tr")) { const H = [...e.closest("table").querySelectorAll("thead th")].map(texto); t = [...e.cells].slice(1).map((c, i) => [H[i + 1], texto(c)].filter(Boolean).join(": ")).join(" · "); }
  else if (e.matches(".perfil")) { titulo = texto(e.querySelector("h3")); t = [e.querySelector(".partido"), ...e.querySelectorAll(".func li"), ...e.querySelectorAll(".nums > div")].map(n => n.matches(".nums > div") ? `${texto(n.querySelector("dd"))} ${texto(n.querySelector("dt"))}` : texto(n).replace(/^(\S+) (?=\1 )/, "")).filter(Boolean).join(" · "); }
  else t = texto(e);
  for (const s of [texto(document.getElementById("t-" + x.aba)), dono && dono !== e && texto(dono.querySelector("h3")), texto(h2)])
   if (s && titulo.endsWith(` (${s})`)) { titulo = titulo.slice(0, -s.length - 3); rotulo = s; }
  if (!e.matches(".perfil, h2")) t = semTitulo(t, titulo);
  itens[x.aba + "/" + x.cod] = {titulo: x.titulo, curto: titulo, rotulo, texto: t.replace(/^[\s·:.,]+/, ""), destino: x.destino || "", foto: e.matches(".perfil") ? e.querySelector("img")?.getAttribute("src") || "" : ""};
 }
 return {abas, itens};
}"""

class Servidor(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

def ler_site():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Servidor, directory=str(RAIZ)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    casa = f"http://127.0.0.1:{s.server_port}/"
    with sync_playwright() as p:
        chrome = os.environ.get("CHROME")
        b = p.chromium.launch(executable_path=chrome) if chrome else p.chromium.launch(channel="chrome")
        pg = b.new_page(locale="pt-BR", timezone_id="America/Sao_Paulo", service_workers="block")
        pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(casa) else r.abort())   # nada de fora: nem contador, nem fotos
        pg.goto(casa, wait_until="load")
        R = pg.evaluate(LER)
        b.close()
    s.shutdown()
    return dict(R["abas"]), R["itens"]

# ---------- página ----------
def pagina(chave, titulo, desc, img, nivel, alvo, link=""):
    """alvo: expressão em JavaScript com o endereço para onde a pessoa vai; link: o mesmo, para quem não for levado sozinho."""
    end = f"{SITE}noticias/topicos/{chave}/"
    raiz = "../" * nivel
    larg, alt = (800, 420) if "previa.jpg" in img else (1200, 630)
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(titulo)} | {NOME}</title>
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="noindex">
<meta property="og:type" content="article">
<meta property="og:site_name" content="{NOME}">
<meta property="og:locale" content="pt_BR">
<meta property="og:url" content="{end}">
<meta property="og:title" content="{esc(titulo)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:image" content="{img}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="{larg}">
<meta property="og:image:height" content="{alt}">
<meta property="og:image:alt" content="{esc(titulo)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="32x32" href="{raiz}favicon-32.png">
<script>/* quem monta a prévia (o iPhone usa um navegador de verdade) fica aqui; a pessoa vai para o item */if(!/bot|facebookexternalhit|whatsapp\\//i.test(navigator.userAgent))location.replace({alvo})</script>
<link rel="stylesheet" href="{raiz}noticias/noticia.css">
</head>
<body>
<header class="cab"><a href="{raiz}"><img src="{raiz}icon-192.png" alt="" width="46" height="46">{NOME}</a></header>
<main><h1>{esc(titulo)}</h1><p>{esc(desc)}</p><div class="acoes"><a href="{esc(link or raiz + "#" + chave)}">Ver no site</a></div></main>
</body>
</html>
"""

js = lambda s: json.dumps(s, ensure_ascii=False).replace("<", "\\u003c")

# ---------- imagem ----------
@functools.cache
def fundo():
    """O mesmo da imagem das notícias: a capa do site à direita, preto à esquerda."""
    im = Image.open(RAIZ / "og-image.jpg").convert("RGB").resize((1200, 630))
    m, (a, b) = Image.new("L", (1200, 1), 0), C["escuro"]
    m.putdata([255 if x < a else max(0, round(255 * (b - x) / (b - a))) for x in range(1200)])
    im.paste((0, 0, 0), (0, 0), m.resize((1200, 630)))
    return im
letra = functools.cache(fonte)

def previa(rotulo, titulo, texto, foto, destino):
    im = fundo().copy()
    arq = RAIZ / foto if foto and not re.match(r"\w+:|/|\.\.", foto) else None
    if arq and arq.is_file():
        im.paste((0, 0, 0), (0, 0, 1200, 630))
        im.paste(ImageOps.fit(ImageOps.exif_transpose(Image.open(arq)).convert("RGB"), (420, 630), Image.LANCZOS, centering=(.5, .3)), (780, 0))
    larg = 680 if arq and arq.is_file() or C["escuro"][0] > 760 else 640    # sem encostar na arte
    d = ImageDraw.Draw(im)
    d.text((52, 44), corta(rotulo, 46), font=letra(28, 600), fill="#fff")
    for tam in range(66, 27, -2):
        f = letra(tam, 800)
        L = quebrar(titulo, f, larg)
        if len(L) * tam * 1.1 <= (270 if texto else 420) and max(map(f.getlength, L)) <= larg + 10:
            break
    y = 96
    for x in L:
        d.text((52, y), x, font=f, fill="#E6FF00")
        y += tam * 1.1
    f, y = letra(31, 400), y + 20
    cabem = min(5, int((530 - y) // 40))
    if texto and cabem > 0:
        T = quebrar(corta(texto, 400), f, larg)
        if len(T) > cabem:
            T = T[:cabem]
            while f.getlength(T[-1] + "…") > larg and " " in T[-1]:
                T[-1] = T[-1].rsplit(" ", 1)[0]
            T[-1] = T[-1].rstrip(" ,;:.·…") + "…"
        for n, x in enumerate(T):
            d.text((52, y + n * 40), x, font=f, fill="#fff")
    d.text((52, 562), NOME, font=letra(26, 600), fill="#fff")
    destino.parent.mkdir(parents=True, exist_ok=True)
    im.resize((800, 420), Image.LANCZOS).save(destino, quality=52, optimize=True, progressive=True)

# ---------- gravação ----------
def main():
    abas, itens = ler_site()
    noticias = json.loads((AQUI / "enderecos.json").read_text(encoding="utf-8"))
    mapa = PASTA / "enderecos.json"
    antes = json.loads(mapa.read_text(encoding="utf-8")) if mapa.exists() else {}
    itens = {k: i for k, i in itens.items() if re.fullmatch(r"[\w-]+/[\w-]+", k) and k.split("/")[0] in abas and resumo_js(i["titulo"]) not in noticias
             and (k.split("/")[0] not in AO_VIVO or k.endswith("/topo"))}
    if not itens:
        raise SystemExit("O site abriu sem nenhum item para compartilhar.")
    vivas = {k.split("/")[0] for k in itens}
    agora = {}
    def imagem(chave, *partes):
        marca, arq = f"{VISUAL}-{resumo_js('|'.join(partes))}", PASTA / chave / "previa.jpg"
        if antes.get(chave) != marca or not arq.exists():
            previa(*partes, arq)
        agora[chave] = marca
        return f"{SITE}noticias/topicos/{chave}/previa.jpg?v={marca}"
    geral = f"Tópico do {NOME}, com a fonte de cada informação."
    abas["ultimas"] = "Últimas notícias"  # a faixa Últimas: o item sai dela em horas, e a pessoa vai direto à matéria
    for aba, nome in abas.items():
        alvo = f'"../../../#{aba}"+(location.hash?"/"+location.hash.slice(1):"")'
        if aba == "ultimas":
            alvo = r'(m=>m?"https://news.google.com/rss/articles/"+m[1]+"?oc=5":"../../../")(location.hash.match(/^#([\w-]+)$/))'
        img = imagem(aba, NOME, nome, "", "")
        gravar(PASTA / aba / "index.html", pagina(aba, nome, geral, img, 3, alvo, "../../../" if aba == "ultimas" else ""))
    for k, i in itens.items():
        aba = k.split("/")[0]
        titulo, texto = limpo(i["titulo"]), limpo(i["texto"]) if aba != "tempo" else "Temperatura, chuva e vento hora a hora, avisos oficiais e a situação de cada dia da semana."
        rotulo = abas[aba] + (f" · {i['rotulo']}" if i["rotulo"] and i["rotulo"] != abas[aba] else "")
        img = imagem(k, rotulo, limpo(i["curto"]), texto, i["foto"])
        destino = i["destino"] if re.match(r"https?://", i["destino"]) else ""
        gravar(PASTA / k / "index.html", pagina(k, titulo, corta(texto, 160) or geral, img, 4, js(destino or f"../../../../#{k}"), destino))
    # o que saiu do site; aba que não montou desta vez fica como estava
    for k, marca in antes.items():
        aba = k.split("/")[0]
        if k in agora:
            continue
        if aba in abas and aba not in vivas and "/" in k:
            agora[k] = marca
            continue
        n = k.count("/") + 3
        gravar(PASTA / k / "index.html", pagina(k, abas.get(aba, NOME), geral, f"{SITE}og-image.jpg", n, js("../" * n + f"#{k}")))
        (PASTA / k / "previa.jpg").unlink(missing_ok=True)
    gravar(mapa, json.dumps(agora, indent=0, sort_keys=True) + "\n")
    print(f"{len(itens)} informações e {len(abas)} abas com prévia")

if __name__ == "__main__":
    main()
