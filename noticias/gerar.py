#!/usr/bin/env python3
"""Cria uma página própria para cada notícia do site: noticias/<endereço>/index.html e a imagem de prévia (previa.jpg).

Uso: python3 noticias/gerar.py     (de qualquer pasta; precisa do node, para ler os dados, e do Pillow, para a imagem)
O mesmo arquivo serve a todos os observatórios; o que muda de um para outro está em site.json.
Quem roda é o GitHub Actions (.github/workflows/noticias.yml), a cada mudança no index.html. Não editar as páginas à mão.

Lê do index.html as edições (EDICOES) e, nas cidades, as apurações, projetos e agenda (LAVRAS, FORMIGA ou CIDADE), e PERFIS do vereadores.js, e grava também:
  paginas.json     a memória do programa: guarda cada notícia, para a página continuar no ar quando ela sair do index.html
  enderecos.json   título -> endereço, usado pelo botão Compartilhar (compartilhar/compartilhar.js)
  sitemap.xml      lista das páginas para os buscadores

Só junta fatos com ligação segura: mesmo endereço de fonte, mesmo projeto ou mesma compra (número no sistema da Câmara ou no PNCP).
Notícia apagada de uma edição que continua no site sai do ar, se "retirar" for true em site.json (em Minas não: a edição troca notícias ao longo do dia).
Para tirar uma página do ar à mão, ponha "retirada": true na notícia, em paginas.json.
Se a fonte de uma notícia for só um exemplo (um projeto entre vários), "sem_ligacao": true, no mesmo lugar, deixa a página sem votos nem linha do tempo.
"""
import datetime, html, json, pathlib, re, subprocess, unicodedata
from urllib.parse import quote
from PIL import Image, ImageDraw, ImageFont

AQUI = pathlib.Path(__file__).resolve().parent
RAIZ = AQUI.parent
C = json.loads((AQUI / "site.json").read_text(encoding="utf-8"))
SITE, NOME = C["url"], C["nome"]
DIAS_PREVIA = 120                # depois disso a página usa a imagem do site: a pasta não cresce sem fim
VISUAL = 1                       # aumentar para refazer todas as imagens de prévia
MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split()
esc = lambda s: html.escape(str(s or ""), quote=True)
limpo = lambda s: re.sub(r"\s+", " ", str(s or "")).strip()

# ---------- dados do site ----------
LER = r"""
const fs = require("fs"), vm = require("vm"), h = fs.readFileSync("index.html", "utf8");
const bloco = (nome, fim) => { const i = h.indexOf(`\nconst ${nome} = `), f = h.indexOf(`\n${fim};`, i); if (i < 0 || f < 0) throw new Error("não achei " + nome + " no index.html"); return h.slice(i, f + 3); };
const local = process.argv[1], p = local && fs.existsSync("vereadores.js") ? fs.readFileSync("vereadores.js", "utf8") : "const PERFIS = {};";
const c = bloco("EDICOES", "]") + (local ? bloco(local, "}") : "\nconst local = {};") + "\n" + p + `\n;JSON.stringify({EDICOES, LOCAL: ${local || "local"}, PERFIS})`;
process.stdout.write(vm.runInNewContext(c, {}, {timeout: 10000}));
"""
def ler_dados():
    r = subprocess.run(["node", "-e", LER, C["dados"]], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        raise SystemExit("Os dados do index.html não puderam ser lidos:\n" + r.stderr)
    D = json.loads(r.stdout)
    L, P = D["LOCAL"], D["PERFIS"]
    D["LOCAL"] = {"apuracao": (L.get("apuracao") or {}).get("itens") or [], "pauta": L.get("pauta") or [], "agenda": L.get("agenda") or [], "prefeitura": (L.get("prefeitura") or {}).get("lista") or []}
    D["PERFIS"] = {"perfis": P.get("perfis") or [], "projetos": P.get("projetos") or {}, "votacoes": P.get("votacoes") or []}
    # cidades: {itens}. Minas: um bloco por aba, sem as cidades, que têm as páginas delas; "destaques" só aponta para as outras abas
    for E in D["EDICOES"]:
        E["itens"] = E.get("itens") or [i for k, v in E.items() if isinstance(v, dict) and k not in ("destaques", "lavras", "formiga") for i in v.get("itens") or []]
    return D

def resumo_js(s):
    """Mesmo cálculo da função resumo() do compartilhar.js."""
    h = 2166136261
    for c in s:
        h = ((h ^ ord(c)) * 16777619) & 0xFFFFFFFF
    d = ""
    while True:
        h, r = divmod(h, 36)
        d = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + d
        if not h:
            return d

# ---------- datas ----------
def partes(d):
    return [int(x) for x in d.split("-")]
def longa(d):
    a, m, x = partes(d)
    return f"{'1º' if x == 1 else x} de {MESES[m - 1]} de {a}"
def curta(d):
    a, m, x = partes(d)
    return f"{x}/{m}/{a}"
data_ok = lambda d: bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d or "")))
url_ok = lambda u: bool(re.match(r"https?://", str(u or "")))

# ---------- ligações ----------
def chaves(*urls):
    """O que identifica o assunto de um endereço: projeto, lei, compra ou a própria página. Pauta de reunião trata de vários assuntos e não vale."""
    K = set()
    for u in filter(url_ok, urls):
        if m := re.search(r"//sapl\.[^/]+/(materia|norma)/(\d+)", u):
            K.add(f"{m[1]}/{m[2]}")
        elif m := re.search(r"//sapl\.[^/]+/media/sapl/public/materialegislativa/\d+/(\d+)/", u):
            K.add(f"materia/{m[1]}")
        elif m := re.search(r"pncp\.gov\.br/app/editais/(\d+)/(\d+)/(\d+)", u) or re.search(r"pncp\.gov\.br/pncp-api/v1/orgaos/(\d+)/compras/(\d+)/(\d+)/", u):
            K.add("pncp/" + "/".join(m.groups()))
        elif "/sessaoplenaria/" not in u and re.match(r"https?://[^/]+/.{25,}", u) and not re.search(r"[?&]q=", u):
            K.add(u)
    return K

def familias(perfis):
    """Junta o projeto, o veto a ele e a lei em que ele virou."""
    F, proj = {}, perfis["projetos"]
    for i, p in proj.items():
        F[f"materia/{i}"] = f"materia/{i}"
        for k in chaves(p.get("lei")):
            F[k] = f"materia/{i}"
    for v in perfis["votacoes"]:
        if v["veto"]:
            alvo = re.sub(r"^Veto.*? ao ", "", v["r"])
            iguais = [i for i, p in proj.items() if p["r"] == alvo and p["t"] == v["t"]]
            if len(iguais) == 1:
                F[f"materia/{v['id']}"] = f"materia/{iguais[0]}"
    return F

# ---------- memória das notícias ----------
def endereco(titulo, data, usados):
    s = unicodedata.normalize("NFD", titulo.lower()).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-z0-9]+", "-", re.sub(r"(?<=\d)[.,](?=\d)", "-", s)).strip("-")
    if len(s) > 65:                         # corta em palavra inteira e não termina em número solto nem em preposição
        s = re.sub(r"(-(a|o|e|as|os|de|da|do|das|dos|em|no|na|nos|nas|para|por|com|sem|ate|que|um|uma|r|\d+))+$", "", s[:66].rsplit("-", 1)[0])
    s = s or "noticia"
    base, n = s, 2
    if s in usados:
        s = base = f"{base}-{data}"
    while s in usados:
        s, n = f"{base}-{n}", n + 1
    return s

def atualizar(paginas, D):
    """Põe em paginas.json as notícias do index.html. Uma notícia da edição e uma apuração com a mesma fonte e a mesma data são a mesma página."""
    vivos = [("edicao", E["data"], i) for E in D["EDICOES"] for i in E["itens"]] + [("apuracao", None, i) for i in D["LOCAL"]["apuracao"]]
    vivos = [(t, e, i) for t, e, i in vivos if limpo(i.get("titulo")) and limpo(i.get("resumo")) and data_ok(i.get("data"))]
    titulos = {(t, limpo(i["titulo"])) for t, _, i in vivos}
    vistos = set()
    def achar(tipo, ed, i):
        T, meus = limpo(i["titulo"]), [p for p in paginas if (p["endereco"], tipo) not in vistos]
        for p in meus:                      # a mesma notícia, já guardada
            v = p.get(tipo)
            if v and limpo(v["titulo"]) == T and (v["url"] == i["url"] or v["data"] == i["data"]):
                return p
        for p in meus:                      # mesma fonte e mesma data: título corrigido, ou o par edição e apuração
            v, o = p.get(tipo), p.get("apuracao" if tipo == "edicao" else "edicao")
            if v and v["url"] == i["url"] and v["data"] == i["data"] and (tipo, limpo(v["titulo"])) not in titulos:
                return p
            if not v and o and o["url"] == i["url"] and o["data"] == i["data"] and (limpo(o["titulo"]) == T or "/sessaoplenaria/" not in i["url"]):
                return p
    edicoes = {E["data"] for E in D["EDICOES"]}
    for tipo, ed, i in vivos:
        i = {**i, "url": i.get("url") or ""}
        repetida = tipo == "edicao" and next((p for p in paginas if (p["endereco"], tipo) in vistos and limpo(p[tipo]["titulo"]) == limpo(i["titulo"]) and p[tipo]["url"] == i["url"]), None)
        if repetida:                        # a mesma notícia em duas edições: fica o texto da mais nova e a data da primeira
            repetida["publicada"] = min(repetida["publicada"], ed)
            continue
        p = achar(tipo, ed, i)
        if not p:
            p = {"endereco": endereco(limpo(i["titulo"]), i["data"], {x["endereco"] for x in paginas}), "publicada": ed or i["data"]}
            paginas.append(p)
        vistos.add((p["endereco"], tipo))
        p[tipo] = i
        if ed:
            p["edicao_de"] = ed
            p["publicada"] = min(p["publicada"], ed) if tipo != "edicao" or "edicao" in p else ed
    # notícia apagada de uma edição que continua no site: foi retirada de propósito
    for p in paginas:
        if C["retirar"] and "edicao" in p and (p["endereco"], "edicao") not in vistos and p.get("edicao_de") in edicoes:
            if "apuracao" in p:
                del p["edicao"], p["edicao_de"]
            else:
                p.setdefault("retirada", "auto")
        elif p.get("retirada") == "auto":   # voltou para a edição
            del p["retirada"]

# ---------- o que se junta a cada notícia ----------
def completar(paginas, D):
    P, L = D["PERFIS"], D["LOCAL"]
    nomes = {str(x["id"]): x["nome"] for x in P["perfis"]}
    F = familias(P)
    fam = lambda K: {F.get(k, k) for k in K}
    ativas = [p for p in paginas if not p.get("retirada")]
    for p in ativas:
        # vale a fonte principal; os outros documentos, só se ela não disser o projeto e eles apontarem um projeto só
        I = [p[t] for t in ("edicao", "apuracao") if t in p]
        K, R = chaves(*(i["url"] for i in I)), chaves(*(d.get("url") for i in I for d in i.get("docs") or []))
        if not any(re.match(r"(materia|norma|pncp)/", k) for k in K):
            M, N = [{k for k in R if k.startswith(x)} for x in ("materia/", "norma/")]
            K |= M | N if len(M) == 1 and len(N) <= 1 else set()
        p["_k"] = set() if p.get("sem_ligacao") else fam(K)
    for p in ativas:
        K = p["_k"]
        # votação com o voto de cada um: a mais recente do projeto
        for v in sorted(P["votacoes"], key=lambda v: v["d"], reverse=True):
            if fam({f"materia/{v['id']}"}) & K:
                g = {}
                for i, x in v["v"].items():
                    if str(i) in nomes:
                        g.setdefault(x, []).append(nomes[str(i)])
                p["voto"] = {"id": v["id"], "titulo": v["t"], "data": v["d"], "veto": v["veto"], "resultado": v["res"], "votos": {x: sorted(n, key=lambda s: unicodedata.normalize("NFD", s)) for x, n in g.items()}}
                break
        S = [x for x in L["pauta"] if fam(chaves(x["url"])) & K]
        if len(S) == 1:
            p["situacao"] = {"projeto": S[0]["projeto"], "texto": S[0]["situacao"], "data": S[0]["atualizado"]}
        # outros fatos do mesmo assunto; os que saem do site ficam guardados, menos data futura que foi desmarcada
        novos = [{"tipo": "projeto", "data": x["d"], "texto": "O projeto é apresentado na Câmara.", "url": f"{C['materia']}{i}"} for i, x in P["projetos"].items() if f"materia/{i}" in K]
        novos += [{"tipo": "agenda", "data": x["data"], "texto": x["evento"], "url": x["url"]} for x in L["agenda"] if fam(chaves(x["url"])) & K]
        novos += [{"tipo": "prefeitura", "data": x["quando"], "texto": x["titulo"], "url": x["url"]} for x in L["prefeitura"] if fam(chaves(x["url"])) & K]
        novos = [f for f in novos if data_ok(f["data"])]
        hoje, vivos = D["EDICOES"][0]["data"], {(f["tipo"], f["url"]) for f in novos}
        p["fatos"] = novos + [f for f in p.get("fatos", []) if (f["tipo"], f["url"]) not in vivos and not (f["tipo"] == "agenda" and f["data"] > hoje)]

def principal(p):
    """Título da edição, que é o que aparece no início do site, e o texto mais completo dos dois."""
    e, a = p.get("edicao"), p.get("apuracao")
    base = e or a
    return limpo(base["titulo"]), limpo(max((x["resumo"] for x in (a, e) if x), key=len)), base["data"], limpo(base.get("tag") or base.get("eixo"))

def frase_voto(v):
    n = {x: len(v["votos"].get(x, [])) for x in "SNA"}
    s, c, quando = n["S"], n["N"], curta(v["data"])
    abst = f", com {n['A']} {'abstenção' if n['A'] == 1 else 'abstenções'}" if n["A"] else ""
    if v["veto"]:
        if "derrubado" in v["resultado"].lower():
            return f"{c} a {s}", f"pela derrubada do veto {C['veto']}, em {quando}{abst}", f"A Câmara derruba o veto {C['veto']} por {c} a {s}."
        return "Veto mantido", f"{c} {'voto' if c == 1 else 'votos'} para derrubar e {s} para manter, em {quando}{abst}", f"A Câmara mantém o veto {C['veto']}."
    if "aprovad" in v["resultado"].lower():
        return f"{s} a {c}", f"pela aprovação do projeto, em {quando}{abst}", f"A Câmara aprova o projeto por {s} a {c}."
    return v["resultado"], f"{s} a favor e {c} contra, em {quando}{abst}", f"A Câmara vota o projeto: {v['resultado'].lower()}."

def linha_do_tempo(p, ativas):
    """Um fato por data. Na mesma data, vale primeiro a própria notícia, depois a votação e as outras notícias."""
    titulo, _, data, _ = principal(p)
    F = [(data, titulo, None)]
    if v := p.get("voto"):
        F.append((v["data"], frase_voto(v)[2], None))
    for o in ativas:
        if o is not p and o["_k"] & p["_k"]:
            t, _, d, _ = principal(o)
            F.append((d, t, o["endereco"]))
    ordem = {"projeto": 0, "agenda": 1, "prefeitura": 2}
    F += [(f["data"], limpo(f["texto"]), None) for f in sorted(p.get("fatos", []), key=lambda f: ordem[f["tipo"]])]
    U = {}
    for f in F:
        U.setdefault(f[0], f)
    return [U[d] for d in sorted(U)] if len(U) > 1 else []

# ---------- página ----------
ABREV = r"(?:\b(?:Dr|Dra|Sr|Sra|Av|Prof|Profa|Pe|St|Sta|art|arts|inc|nº|n|p|pág|ex|[A-ZÀ-Ú])\.)$"
def frases(t):
    R = []
    for x in re.split(r"(?<=[.!?])\s+(?=[A-ZÀ-Ú0-9“\"])", t):
        if R and re.search(ABREV, R[-1]):
            R[-1] += " " + x
        else:
            R.append(x)
    return R
def corta(t, n):
    return t if len(t) <= n else re.sub(r"[\s,;:.]+\S*$", "", t[:n]) + "…"
def link(u, t):
    return f'<a href="{esc(u)}" target="_blank" rel="noopener">{esc(t)}</a>' if url_ok(u) else esc(t)

def pagina(p, ativas, medicao, recente=True):
    titulo, texto, data, tag = principal(p)
    end = f"{SITE}noticias/{p['endereco']}/"
    e, a = p.get("edicao"), p.get("apuracao")
    F = frases(texto)
    img = f"{end}previa.jpg" if recente else f"{SITE}og-image.jpg"
    desc = corta(texto, 160)
    if a and limpo(a.get("porque")):
        nota = f'<div class="nota"><p><b>Por que importa:</b> {esc(limpo(a["porque"]))}</p></div>'
    elif e and limpo(e.get("angulo")):
        nota = f'<div class="nota"><p><b>Ângulo:</b> {esc(limpo(e["angulo"]))}</p></div>'
    else:
        nota = ""
    fontes = []
    citadas = ([(a["url"], a["doc"])] if a else []) + ([(e["url"], e["fonte"])] if e else []) + [(d["url"], d["doc"]) for d in (a or {}).get("docs") or []]
    for u, t in citadas:
        if limpo(t) and u not in [x[0] for x in fontes]:
            fontes.append((u, limpo(t)))
    corpo = "".join(f"<p>{esc(x)}</p>\n" for x in F) + nota
    if s := p.get("situacao"):
        corpo += f'\n<h2>Situação do projeto</h2>\n<p><b>{esc(s["projeto"])}.</b> {esc(s["texto"].rstrip("."))}. <span class="leve">Atualizado em {curta(s["data"])}.</span></p>'
    if v := p.get("voto"):
        placar, resto, _ = frase_voto(v)
        nomes = {"N": "Pela derrubada do veto", "S": "Pela manutenção do veto"} if v["veto"] else {"S": "A favor", "N": "Contra"}
        nomes |= {"A": "Abstenção", "X": "Não votou"}
        corpo += f'\n<h2>Como votou cada vereador</h2>\n<p><b>{esc(v["titulo"])}</b></p>\n<p class="placar"><strong>{esc(placar)}</strong> <span>{esc(resto)}</span></p>'
        for x, n in nomes.items():
            if v["votos"].get(x):
                corpo += f'\n<h3>{n}</h3>\n<ul class="nomes">{"".join(f"<li>{esc(q)}</li>" for q in v["votos"][x])}</ul>'
        if (u := f"{C['materia']}{v['id']}") not in [x[0] for x in fontes]:
            fontes.append((u, "votação no sistema da Câmara"))
    T = linha_do_tempo(p, ativas)
    if T:
        corpo += '\n<h2>Linha do tempo</h2>\n<dl>' + "".join(f'<dt>{curta(d)}</dt><dd>{f"<a href='../{o}/'>{esc(t)}</a>" if o else esc(t)}</dd>' for d, t, o in T) + "</dl>"
    zap = "https://wa.me/?text=" + quote(f"{titulo}\n{end}", safe="")
    atual = max([p["publicada"], data] + [x["data"] for x in (a, p.get("situacao")) if x])
    ld = json.dumps({"@context": "https://schema.org", "@type": "NewsArticle", "headline": titulo, "description": desc, "datePublished": p["publicada"], "dateModified": atual, "inLanguage": "pt-BR",
                     "image": [img], "mainEntityOfPage": end, "author": {"@type": "Organization", "name": NOME, "url": SITE}, "publisher": {"@type": "Organization", "name": NOME, "url": SITE}}, ensure_ascii=False).replace("<", "\\u003c")
    p["_atual"] = atual
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(titulo)} | {NOME}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{end}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="{NOME}">
<meta property="og:locale" content="pt_BR">
<meta property="og:url" content="{end}">
<meta property="og:title" content="{esc(titulo)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:image" content="{img}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="{C['largura'] if recente else 1200}">
<meta property="og:image:height" content="{C['largura'] * 21 // 40 if recente else 630}">
<meta property="og:image:alt" content="{esc(titulo)}">
<meta property="article:published_time" content="{p['publicada']}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{ld}</script>
<link rel="icon" type="image/png" sizes="32x32" href="../../favicon-32.png">
<link rel="apple-touch-icon" href="../../apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Libre+Franklin:wght@400;600;800&amp;display=swap" rel="stylesheet">
<link rel="stylesheet" href="../noticia.css">
</head>
<body>
<header class="cab"><a href="../../"><img src="../../icon-192.png" alt="" width="46" height="46">{NOME}</a></header>
<main>
<p class="meta"><b>{esc(tag)}</b> · {longa(data)}</p>
<h1>{esc(titulo)}</h1>
<img class="faixa" src="../faixa.jpg" alt="{esc(C['ilustracao'])}" width="532" height="279">
{corpo}
<div class="acoes"><a href="../../">Ver todas as notícias {C['de']}</a><a href="{esc(zap)}" target="_blank" rel="noopener">Compartilhar no WhatsApp</a></div>
<p class="fontes">{"Fontes" if len(fontes) > 1 else "Fonte"}: {"; ".join(link(u, t) for u, t in fontes)}.</p>
</main>
<footer><div><p>{NOME} · atualizado diariamente.</p><p>Por @andredpadua.</p>{medicao}</div></footer>
</body>
</html>
"""

RETIRADA = f"""<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=../../"><title>{NOME}</title></head>
<body><p><a href="../../">{NOME}</a></p></body></html>
"""

# ---------- imagem de prévia ----------
def fonte(tam, peso):
    f = ImageFont.truetype(str(AQUI / "fonte" / "LibreFranklin.ttf"), tam)
    f.set_variation_by_axes([peso])
    return f
def quebrar(t, f, larg):
    L = [""]
    for w in t.replace("R$ ", "R$\u00a0").split(" "):   # o valor não se separa do cifrão
        x = f"{L[-1]} {w}".strip()
        if f.getlength(x) <= larg or not L[-1]:
            L[-1] = x
        else:
            L.append(w)
    return L
def previa(titulo, destino):
    """Capa do site à direita e o título à esquerda, na maior letra que couber."""
    im = Image.open(RAIZ / "og-image.jpg").convert("RGB").resize((1200, 630))
    m = Image.new("L", (1200, 1), 0)
    a, b = C["escuro"]              # até a, tudo preto; de a até b, a arte vai aparecendo
    m.putdata([255 if x < a else max(0, round(255 * (b - x) / (b - a))) for x in range(1200)])
    im.paste((0, 0, 0), (0, 0), m.resize((1200, 630)))
    d = ImageDraw.Draw(im)
    for tam in range(66, 27, -2):
        f = fonte(tam, 800)
        L = quebrar(titulo, f, 680)
        if len(L) * tam * 1.1 <= 440 and max(map(f.getlength, L)) <= 690:
            break
    for n, x in enumerate(L):
        d.text((52, 64 + n * tam * 1.1), x, font=f, fill="#E6FF00")
    d.text((52, 552), NOME, font=fonte(28, 600), fill="#fff")
    if C["largura"] != 1200:
        im = im.resize((C["largura"], C["largura"] * 21 // 40), Image.LANCZOS)
    im.save(destino, quality=64, optimize=True, progressive=True)

# ---------- gravação ----------
def gravar(arq, t):
    if not arq.exists() or arq.read_text(encoding="utf-8") != t:
        arq.parent.mkdir(parents=True, exist_ok=True)
        arq.write_text(t, encoding="utf-8")

def main():
    D = ler_dados()
    mem = AQUI / "paginas.json"
    paginas = json.loads(mem.read_text(encoding="utf-8")) if mem.exists() else []
    atualizar(paginas, D)
    completar(paginas, D)
    # contador, Google Analytics e aviso de cookies: os mesmos do rodapé do site
    m = re.search(r'<p id="contador".*?<!-- /google-analytics -->', (RAIZ / "index.html").read_text(encoding="utf-8"), re.S)
    if not m:
        raise SystemExit("Não achei no index.html o bloco do contador e do Google Analytics.")
    ativas = [p for p in paginas if not p.get("retirada")]
    velha = (datetime.date(*partes(D["EDICOES"][0]["data"])) - datetime.timedelta(DIAS_PREVIA)).isoformat()
    for p in paginas:
        pasta = AQUI / p["endereco"]
        if p.get("retirada"):
            gravar(pasta / "index.html", RETIRADA)
            (pasta / "previa.jpg").unlink(missing_ok=True)
            continue
        recente = p["publicada"] > velha
        gravar(pasta / "index.html", pagina(p, ativas, m[0], recente))
        if not recente:
            (pasta / "previa.jpg").unlink(missing_ok=True)
            p.pop("previa", None)
            continue
        marca = f"{VISUAL}-{resumo_js(principal(p)[0])}"
        if p.get("previa") != marca or not (pasta / "previa.jpg").exists():
            previa(principal(p)[0], pasta / "previa.jpg")
            p["previa"] = marca
    ativas.sort(key=lambda p: (p["publicada"], p["endereco"]), reverse=True)
    # se duas notícias têm o mesmo título, vale a mais nova
    E = {resumo_js(limpo(p[t]["titulo"])): p["endereco"] for p in reversed(ativas) for t in ("apuracao", "edicao") if t in p}
    gravar(AQUI / "enderecos.json", json.dumps(E, indent=0, sort_keys=True) + "\n")
    gravar(AQUI / "sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
           + "".join(f"  <url><loc>{SITE}noticias/{p['endereco']}/</loc><lastmod>{p['_atual']}</lastmod></url>\n" for p in ativas) + "</urlset>\n")
    gravar(mem, json.dumps([{k: v for k, v in p.items() if k[0] != "_"} for p in paginas], ensure_ascii=False, indent=1) + "\n")
    print(f"{len(ativas)} páginas no ar, {len(paginas) - len(ativas)} retiradas")

if __name__ == "__main__":
    main()
