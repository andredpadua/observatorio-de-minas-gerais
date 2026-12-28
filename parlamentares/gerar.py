#!/usr/bin/env python3
"""Gera os dados das abas Deputados estaduais, Deputados federais e Senadores.

Uso: python3 parlamentares/gerar.py [estaduais] [federais] [senadores]     (sem nada, faz os três)
Só usa a biblioteca padrão, o curl e o pdftotext. Fontes: dados abertos da ALMG, da Câmara e do Senado.
Grava <casa>.json, busca-<casa>.json (aba Lupa), projetos/<casa>-<id>.json e fotos/<casa>-<id>.jpg. Se uma casa falhar, os arquivos dela ficam como estavam.
"""
import collections, csv, datetime, json, pathlib, re, shutil, subprocess, sys, tempfile, time, unicodedata
from concurrent.futures import ThreadPoolExecutor

AQUI = pathlib.Path(__file__).resolve().parent
TMP = pathlib.Path(tempfile.mkdtemp(prefix="parlamentares-"))
HOJE = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=3)).date().isoformat()
LEGISLATURA, INICIO, FIM = 57, "2023-02-01", "2027-01-31"      # ALMG: 20ª legislatura, mesmas datas. Trocar em 1º/2/2027.
ANOS = range(2023, min(int(HOJE[:4]), 2026) + 1)
CUR = json.loads((AQUI / "curadoria.json").read_text(encoding="utf-8"))
csv.field_size_limit(10**9)

PARTIDOS = {"AVANTE": "Avante", "CIDADANIA": "Cidadania", "DC": "Democracia Cristã", "MDB": "Movimento Democrático Brasileiro", "MISSÃO": "Missão", "NOVO": "Novo", "PCdoB": "Partido Comunista do Brasil",
    "PDT": "Partido Democrático Trabalhista", "PL": "Partido Liberal", "PMN": "Partido da Mobilização Nacional", "PODE": "Podemos", "PP": "Progressistas", "PRD": "Partido Renovação Democrática",
    "PSB": "Partido Socialista Brasileiro", "PSD": "Partido Social Democrático", "PSDB": "Partido da Social Democracia Brasileira", "PSOL": "Partido Socialismo e Liberdade", "PT": "Partido dos Trabalhadores",
    "PV": "Partido Verde", "REDE": "Rede Sustentabilidade", "Republicanos": "Republicanos", "Solidariedade": "Solidariedade", "União": "União Brasil"}
IGUAL = {"REPUBLICANOS": "Republicanos", "REPUBLIC": "Republicanos", "SOLIDARIEDADE": "Solidariedade", "SOLIDARI": "Solidariedade", "UNIÃO": "União", "PODEMOS": "PODE", "PC DO B": "PCdoB", "PCDOB": "PCdoB", "NOVO": "Novo", "AVANTE": "Avante", "CIDADANIA": "Cidadania", "REDE": "Rede"}
partido = lambda s: IGUAL.get((s or "").strip().upper(), (s or "").strip())
nome_partido = lambda s: PARTIDOS.get(s) or PARTIDOS.get(s.upper()) or s

# ---------- ferramentas ----------
def curl(url, destino=None, segundos=120, extra=()):
    for n in range(5):
        alvo = destino or TMP / f"r{time.monotonic_ns()}"
        r = subprocess.run(["curl", "-sSfL", "--compressed", "-m", str(segundos), "-H", "Accept: application/json, */*", *extra, "-o", str(alvo), url], capture_output=True, text=True)
        if r.returncode == 0:
            if destino: return destino
            t = alvo.read_bytes(); alvo.unlink(); return t
        if " 404" in r.stderr: break
        time.sleep(1 + 2 * n)
    raise RuntimeError(f"não respondeu: {url} {r.stderr.strip()}")
def js(url, **k):
    for n in range(3):
        try: return json.loads(curl(url, **k))
        except ValueError: time.sleep(2)
    raise RuntimeError(f"resposta inválida: {url}")
def varios(f, itens, n=6):
    with ThreadPoolExecutor(n) as ex: return list(ex.map(f, itens))
def lista(x): return x if isinstance(x, list) else [] if x is None else [x]
chave = lambda s: re.sub(r"[^a-z]", "", unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower())
milhar = lambda n: f"{int(n):,}".replace(",", ".")
def titulo(r, casa): return CUR["titulos_mg" if casa == "estaduais" else "titulos_br"].get(r.split(",")[0])
def frase(e, limite=230):
    t = " ".join((e or "").split("NOVA EMENTA:")[-1].split()).strip("“”\" ")
    t = re.sub(r",? e dá outras providências\.?$", "", t, flags=re.I)
    letras = [c for c in t if c.isalpha()]
    if letras and sum(c.isupper() for c in letras) / len(letras) > .6: t = t.capitalize()
    return t if len(t) <= limite else t[:limite - 3].rsplit(" ", 1)[0] + "…"
def nome_proprio(s):
    if s != s.upper(): return s
    return " ".join(p.lower() if p.lower() in ("de", "da", "do", "das", "dos", "e") else p.capitalize() for p in s.split())
ORGAO_FORA = re.compile(r"Membros das Comissões Permanentes|emitir parecer|Comissão Especial Indicações|Proposta de Emenda à Constituição|TESTE", re.I)
ORDEM = ("Presiden", "1º Vice-p", "Vice-p", "2º Vice-p", "3º Vice-p", "Relator", "Coordenador", "Membro")
def funcoes(pares):
    """[[cargo, órgão]] sem repetição (fica o cargo mais alto) e sem comissões de um só parecer."""
    alto = {}
    grau = lambda c: next((i for i, o in enumerate(ORDEM) if c.startswith(o)), 5)
    for c, o in pares:
        o = o.split(", criada pel")[0].strip()
        o = re.sub(r"Conceição do Par$", "Conceição do Pará", o)        # a Câmara corta o nome
        if o == o.upper() and " " in o: o = nome_proprio(o)
        c = re.sub(r"\s*''ad hoc''", "", c).replace("Vice-P", "Vice-p").replace("Relator-Parcial", "Relator parcial")
        if ORGAO_FORA.search(o) or o in CUR["orgaos_encerrados"]: continue
        if o not in alto or grau(c) < grau(alto[o]): alto[o] = c
    return [[c, o] for o, c in sorted(alto.items(), key=lambda x: (grau(x[1]), x[0]))]
def bancada(n):
    n = re.sub(r" na CD$", " na Câmara", re.sub(r" no CN$", " no Congresso", n)).replace(" - Fe Brasil", "")
    if "," in n: return "bloco " + ", ".join(partido(x).replace("PSDB CIDADANIA", "PSDB Cidadania") for x in n.split(", "))
    return f"bancada d{'a' if n.upper() == 'REDE' else 'o'} {partido(n)}" if partido(n) != n or n.upper() in PARTIDOS else n
def bio_prof(prof): return ", ".join(x.strip(" .") for x in prof if x and "não declarada" not in x.lower())
def foto(casa, k, url):
    f = AQUI / "fotos" / f"{casa}-{k}.jpg"
    if not f.exists():
        f.parent.mkdir(exist_ok=True)
        try:
            b = curl(url)
            r = subprocess.run(["convert", "-", "-auto-orient", "-background", "white", "-flatten", "-resize", "420x560>", "-strip", "-quality", "82", "jpg:-"], input=b, capture_output=True) if shutil.which("convert") else None
            if r and r.returncode == 0: b = r.stdout          # o ImageMagick só reduz; sem ele, a foto fica no tamanho original
            if b[:2] == b"\xff\xd8": f.write_bytes(b)
        except RuntimeError as e: print("sem foto:", k, e)
    return f"parlamentares/fotos/{f.name}" if f.exists() else ""
def indice(casa, perfis):
    """busca-<casa>.json, usado pela aba Lupa: cada projeto uma vez só, [número, título, data, situação, [ids dos autores], total de autores, link]."""
    P = {}
    for p in perfis:
        for x in json.loads((AQUI / "projetos" / f"{casa}-{p['id']}.json").read_text(encoding="utf-8")):
            P.setdefault(x["u"], [x["r"], x["t"], x["d"], x["st"], [], x["n"], x["u"]])[4].append(p["id"])
    L = sorted(P.values(), key=lambda x: x[2], reverse=True)
    (AQUI / f"busca-{casa}.json").write_text("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in L) + "\n]\n", encoding="utf-8")

def gravar(casa, d, projetos, minimo):
    """minimo: {'perfis': n, 'votacoes': n}; abaixo disso, a fonte falhou e nada é gravado."""
    if len(d["perfis"]) < minimo["perfis"] or len(d["votacoes"]) < minimo["votacoes"]:
        raise RuntimeError(f"dados incompletos: {len(d['perfis'])} perfis e {len(d['votacoes'])} votações")
    d["perfis"].sort(key=lambda p: chave(p["nome"]))
    enxuto = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    pasta = AQUI / "projetos"; pasta.mkdir(exist_ok=True)
    for p in d["perfis"]:
        L = sorted(projetos.get(p["id"], []), key=lambda x: x["d"], reverse=True)
        p["np"], p["nl"] = len(L), sum(x["s"] == "lei" for x in L)
        (pasta / f"{casa}-{p['id']}.json").write_text("[" + ",\n".join(map(enxuto, L)) + "]\n", encoding="utf-8")
    vivos = {f"{casa}-{p['id']}.json" for p in d["perfis"]}
    for f in pasta.glob(f"{casa}-*.json"):
        if f.name not in vivos: f.unlink()
    indice(casa, d["perfis"])
    d = {"atualizado": HOJE, "inicio": INICIO, **d}
    (AQUI / f"{casa}.json").write_text("{\n" + ",\n".join(enxuto(k) + ":" + ("[\n" + ",\n".join(map(enxuto, v)) + "\n]" if isinstance(v, list) else enxuto(v)) for k, v in d.items()) + "\n}\n", encoding="utf-8")
    print(f"{casa}: {len(d['perfis'])} perfis, {len(d['votacoes'])} votações, {sum(p['np'] for p in d['perfis'])} projetos, {d['semNome']} sem voto individual.")
    falta = [f"{v['r']}: {v['t']}" for v in d["votacoes"] if not titulo(v["r"], casa) and (casa != "estaduais" or v["div"])]
    print(f"  Votações sem título simples em curadoria.json ({len(falta)}):", *falta[:400], sep="\n    ")
def fechar_votos(casa, perfis, votacoes):
    """votacoes[i]['v'] = {id: letra}. Vira uma letra por votação em cada perfil; '-' = sem registro."""
    votacoes.sort(key=lambda v: (v["d"], v["r"]), reverse=True)
    for p in perfis: p["v"] = "".join(v["v"].get(p["id"], "-") for v in votacoes)
    # "desde" só vale para quem entrou no meio da legislatura; se já votava antes, a data é só de retorno ou troca de partido.
    for p in perfis:
        if p["desde"] <= "2023-03-01" or any(c != "-" and v["d"] < p["desde"] for c, v in zip(p["v"], votacoes)): p["desde"] = ""
    for v in votacoes:
        s, n = v.pop("sn"); v["div"] = min(s, n) * 10 >= s + n     # dividida: o lado perdedor teve ao menos 10%
        v["t"] = titulo(v["r"], casa) or v["t"]
        del v["v"]

# ---------- Assembleia Legislativa ----------
ALMG = "https://dadosabertos.almg.gov.br/api/v2/"
TIPO = {"PL": "Projeto de Lei", "PLC": "Projeto de Lei Complementar", "PEC": "Proposta de Emenda à Constituição"}
def almg_proposicoes(x):
    tipo, ano = x; L, p = [], 1
    while True:
        r = js(f"{ALMG}proposicoes/pesquisa/direcionada?tipo={tipo}&ano={ano}&tp=100&p={p}&formato=json")["resultado"]
        L += r.get("listaItem") or []
        if len(L) >= r["noOcorrencias"]: return L
        if not r.get("listaItem"): raise RuntimeError(f"{tipo}/{ano}: vieram {len(L)} de {r['noOcorrencias']}")
        p += 1
NOME = re.compile(r"([A-ZÀ-Ú][^()\n,:“”\"]*?)\s*\(([A-Za-zÀ-ú ]{2,20})\)")
def ler_nomes(t, ids):
    """Lê os blocos 'Registraram "sim"/"não"/"branco"' de um trecho e devolve {id: letra}."""
    v, fora = {}, set()
    for m in re.finditer(r"Registr(?:aram|ou)\s*,?\s*[“\"”]?\s*(sim|não|branco)\s*[”\"“]?\s*:?(.*?)(?=[–-]?\s*Registr(?:aram|ou)\s*,?\s*[“\"”]?\s*(?:sim|não|branco)|O presidente|A presidenta?|Votação [Nn]ominal publicada|\d+ votos? a favor|\Z)", t, re.S | re.I):
        for nome, _ in NOME.findall(" ".join(re.sub(r"P[áa]gina \d+ de \d+\s+www\.almg\.gov\.br\s+[^\n]*\n", "\n", m[2]).split("\f")).replace("\n", " ").replace(")", "),")):
            k = ids.get(chave(nome))
            if k is None: fora.add(nome.strip()); k = "fora:" + chave(nome)     # ex-deputado sem número: conta no placar
            v[k] = {"s": "S", "n": "N", "b": "A"}[m[1][0].lower()]
    return v, fora
def diario(data):
    """Texto do Diário do Legislativo de um dia (AAAA-MM-DD)."""
    d = data.replace("-", "")
    L = lista(js(f"{ALMG}diario_legislativo/pesquisa?ini={d}&fim={d}&formato=json").get("list", {}).get("lista"))
    t = ""
    for x in L:
        f = curl(x["url"], TMP / f"dl-{x['id']}.pdf")
        t += subprocess.run(["pdftotext", str(f), "-"], capture_output=True, text=True, check=True).stdout
    return t
def estaduais():
    em = js(f"{ALMG}deputados/em_exercicio?formato=json")["list"]
    ja = js(f"{ALMG}deputados/que_exerceram_mandato?formato=json").get("list") or []
    ids = {chave(x["nome"]): x["id"] for x in [*ja, *em]}
    for antigo, novo in CUR["apelidos_almg"].items():
        if chave(novo) in ids: ids[chave(antigo)] = ids[chave(novo)]
    todas = {x["proposicao"]: x for L in varios(almg_proposicoes, [(t, a) for t in ("PL", "PLC", "PEC", "VET") for a in range(2015, ANOS[-1] + 1)], 5) for x in L}
    rot = lambda x: f"{x['siglaTipoProjeto'].strip('.')} {milhar(x['numero'])}/{x['ano']}"

    # votações em Plenário
    cand, desconhecidos = collections.defaultdict(list), collections.Counter()
    for x in todas.values():
        for h in x.get("listaHistoricoTramitacoes") or []:
            t = h["historico"].replace("\r", "")
            if INICIO <= h["data"] <= FIM and h["local"].startswith("Plen") and re.search(r"votação nominal|votos? a favor|Registr(aram|ou) [“\"]", t, re.I):
                cand[x["proposicao"]].append((h["data"], t))
    principal = re.compile(r"^\s*(?:o |a )?(Substitutivo|projeto|proposta|veto)\b", re.I)
    def trechos(t): return [(re.split(r"[:\n]", s[len("Em votação"):].lstrip(" ,"), maxsplit=1)[0].strip(" ."), s) for s in re.split(r"(?=Em votação\b)", t)[1:]]
    pedidos = {}                                    # votações só com placar: dia do Diário -> [(proposição, data)]
    achadas, dias = {}, collections.defaultdict(list)
    for p, L in cand.items():
        veto = todas[p]["siglaTipoProjeto"] == "VET"
        for data, t in sorted(L, reverse=True):
            partes = [(c, ler_nomes(s, ids), s) for c, s in trechos(t) if principal.search(c)]
            for c, (v, f), s in partes: desconhecidos.update(f)
            bons = [(c, v, s) for c, (v, f), s in partes if v]
            if bons:
                achadas[p, data] = (t, bons if veto else bons[:1])
                if not veto: break
            else:
                m = re.search(r"nominal\s+publicada\s+no\s+DL\s+em\s+(\d+)[ /](\d+)[ /](\d{4})", t, re.I)
                if m: dias[f"{m[3]}-{int(m[2]):02}-{int(m[1]):02}"].append((p, data, t))
    # Desde junho de 2026 a API traz só o placar: o voto de cada um sai do Diário do Legislativo.
    def procurar(dia):
        try: txt = diario(dia)
        except RuntimeError as e: print("Diário não lido:", dia, e); return []
        ach = []
        marcas = [(m.start(), m[2].replace(".", ""), m[3], m[1].lower()) for m in re.finditer(r"(?:Votação|Discussão)[^.]{0,80}?\b(Projetos?\s+de\s+Lei\s+Complementar|Projetos?\s+de\s+Lei|Propostas?\s+de\s+Emenda\s+à\s+Constituição|Veto[^.]{0,60}?)\s+nº\s*([\d.]+)/(\d{4})", txt)]
        for p, data, t in dias[dia]:
            x = todas[p]; achou = None
            for i, (ini, n, ano, _) in enumerate(marcas):
                if (n, ano) != (str(int(x["numero"])), x["ano"]): continue
                fim = next((q[0] for q in marcas[i + 1:] if q[1:3] != (n, ano)), len(txt))
                bloco = re.split(r"(?=Em votação,)", txt[ini:fim])[1:]
                for s in bloco:
                    c = " ".join(s[len("Em votação,"):].split("–")[0].split()).strip(" .")
                    v, f = ler_nomes(s, ids)
                    if principal.search(c) and v: achou = (c, v, s, f); break
                if achou: break
            ach.append((p, data, t, achou))
        return ach
    for L in varios(procurar, sorted(dias), 4):
        for p, data, t, a in L:
            if a:
                desconhecidos.update(a[3]); m = re.search(r"(\d+) votos? a favor", t)
                if m and abs(int(m[1]) - sum(x == "S" for x in a[1].values())) > 1:
                    print("  placar não confere:", p, data, m[0], "lidos", collections.Counter(a[1].values())); continue
                achadas[p, data] = (t, [a[:3]])
    ultima = {}
    for (p, data) in achadas:
        if data > ultima.get(p, ""): ultima[p] = data
    votacoes = []
    for (p, data), (t, partes) in achadas.items():
        x = todas[p]; veto = x["siglaTipoProjeto"] == "VET"
        if not veto and data != ultima[p]: continue
        for c, v, s in partes:
            n = collections.Counter(v.values())
            if veto: res = "Veto mantido" if n["N"] < 39 else "Veto derrubado"      # derrubar exige 39 dos 77 votos
            else: res = "Rejeitado" if re.match(r"\s*Rejeitad", t) else "Aprovado"
            turno = next((r for r in ("primeiro turno", "segundo turno", "turno único") if r in " ".join(t.split())), "")
            parte = re.sub(r"^o veto(\s+\d+ \d+)?[\s,]*", "", " ".join(c.split()), flags=re.I) if veto else ""
            while (curta := re.sub(r"([\s,]+(d?[aeo]s?|e|ao|aos|constantes no Anexo V|a))+$|[\s,]+$", "", parte)) != parte: parte = curta
            votacoes.append({"r": rot(x).replace("VET", "Veto") + (f", {parte}" if parte else ""), "t": frase(x.get("ementa") or x.get("assunto")), "d": data, "res": res + (" em " + {"primeiro turno": "1º turno", "segundo turno": "2º turno"}.get(turno, turno) if turno and not veto else ""),
                "pl": f"{n['S']} a {n['N']}", "u": f"https://www.almg.gov.br/projetos-de-lei/{x['siglaTipoProjeto'].strip('.')}/{x['numero']}/{x['ano']}", "veto": veto,
                **({"gov": "S"} if veto or x["autor"].strip().startswith("Governador") else {}), "v": v, "sn": (n["S"], n["N"])})     # posição do governador: a favor do próprio projeto e de manter o veto
    sem = len({p for p in cand} - set(ultima))
    if desconhecidos: print("  nomes não reconhecidos:", desconhecidos.most_common(30))

    # projetos próprios
    eleitos, projetos, outras = {x["id"] for x in em}, collections.defaultdict(list), collections.Counter()
    for x in todas.values():
        tipo = x["siglaTipoProjeto"].strip(".")
        aut = [int(n) for n in re.findall(r"\d+", x.get("matricula") or "")]
        data = min([h["data"] for h in x.get("listaHistoricoTramitacoes") or []] + [x.get("dataPublicacao") or "9999"])
        if tipo not in TIPO or data < INICIO or data > FIM or not aut or not x["autor"].strip().startswith("Deputad"): continue
        s, nl = x["situacao"], x.get("linkLegislacao")
        lei = ""
        if s.startswith("Transformad"):
            sit, st = "lei", f"Virou {'emenda à Constituição' if tipo == 'PEC' else 'lei complementar' if tipo == 'PLC' else 'lei'}" + (f" ({milhar(nl['numero'])}/{nl['ano']})" if nl else "") + (", com veto parcial" if "veto" in s else "")
            if nl: lei = f"https://www.almg.gov.br/legislacao-mineira/texto/{nl['tipo']}/{nl['numero']}/{nl['ano']}/"
        elif s in ("Arquivado", "Retirado de tramitação", "Proposição não recebida", "Projeto vetado totalmente", "Anexado", "Rejeitado"):
            sit, st = "fora", {"Anexado": "Anexado a outro projeto parecido", "Projeto vetado totalmente": "Vetado pelo governador"}.get(s, s)
        else: sit, st = "and", s
        for k in (aut[:1] if tipo == "PEC" else dict.fromkeys(aut)):
            if k in eleitos: projetos[k].append({"r": rot(x), "t": titulo(rot(x), "estaduais") or frase(x.get("ementa")), "d": data, "s": sit, "st": st, "n": len(aut), "u": f"https://www.almg.gov.br/projetos-de-lei/{tipo}/{x['numero']}/{x['ano']}", **({"lei": lei} if lei else {})})

    # cargos
    pag = curl("https://www.almg.gov.br/a-assembleia/mesa-diretora/").decode("utf-8", "replace")
    mesa = {}
    for m in re.finditer(r"/deputados/fotos/(\d+)(.*?)([1-3]?[ºª]?[-\s]*(?:Vice-Presidente|President[ea]|Secretári[oa]))\s+da Assembleia", pag, re.S):
        mesa.setdefault(int(m[1]), " ".join(m[3].replace("ª-Vice", "ª Vice").split()))
    if len(mesa) != 7: raise RuntimeError(f"Mesa da ALMG com {len(mesa)} nomes")
    lider = collections.defaultdict(list)
    for q in ("governo", "minoria", "maioria", "blocos", "bancadas"):
        for b in lista(js(f"{ALMG}representacao_partidaria/{q}/liderancas?formato=json").get("list")):
            nome = b.get("nome") or b.get("sigla") or ""
            nome = {"governo": "Governo", "minoria": "Minoria", "maioria": "Maioria"}.get(q) or (bancada(nome) if q == "bancadas" else nome)
            for x in [*lista(b.get("lider")), *lista(b.get("viceLideres"))]:
                if x: lider[x["id"]].append([x["tipoLideranca"].replace("Vice-Líder", "Vice-líder"), nome])
    perfis = []
    def perfil(x):
        k = x["id"]; q = js(f"{ALMG}deputados/{k}?formato=json")["deputado"]
        com = []
        for c in lista(js(f"{ALMG}deputados/{k}/participacoes_comissoes?formato=json").get("list")):
            if (c.get("dataTermino") or "9999") >= HOJE and c["dataInicio"] <= HOJE and c["participacao"] != "Suplente":
                com.append([{"Efetivo": "Membro"}.get(c["participacao"], c["participacao"]), c["comissao"].get("nomeCompleto") or c["comissao"]["nome"]])
        n = len({l["numeroLegislatura"] for l in lista(q.get("legislaturas"))})
        prof, f = bio_prof([q.get("atividadeProfissional")]), q.get("sexo") == "F"
        nasc = q.get("naturalidadeMunicipio")
        bio = ". ".join(filter(None, [prof, f"Natural de {nasc} ({q.get('naturalidadeUf')})" if nasc else "", f"Está na {n}ª legislatura como deputad{'a' if f else 'o'} estadual" if n > 1 else "Primeira legislatura na Assembleia"])) + "."
        pt = partido(q["partido"])
        return {"id": k, "nome": q["nome"], "completo": nome_proprio(q.get("nomeServidor") or q["nome"]), "sexo": q.get("sexo") or "", "partido": pt, "partidoNome": nome_partido(pt),
            "foto": foto("estaduais", k, f"https://www.almg.gov.br/a-assembleia/deputados/fotos/{k}.jpg"), "url": f"https://www.almg.gov.br/deputados/perfil/{k}", "bio": bio,
            "suplente": q.get("tipoMandato") == "Suplente", "desde": (q.get("inicioSituacao") or {}).get("$", ""), "mesa": mesa.get(k, ""), "funcoes": lider.get(k, []) + funcoes(com)}
    perfis = varios(perfil, em)
    fechar_votos("estaduais", perfis, votacoes)
    gravar("estaduais", {"semNome": sem, "perfis": perfis, "votacoes": votacoes}, projetos, {"perfis": 70, "votacoes": 900})

# ---------- Câmara dos Deputados ----------
CAM = "https://dadosabertos.camara.leg.br/"
def tabela(nome, ano):
    return csv.DictReader(open(curl(f"{CAM}arquivos/{nome}/csv/{nome}-{ano}.csv", TMP / f"{nome}-{ano}.csv", 300), encoding="utf-8-sig"), delimiter=";")
def federais():
    varios(lambda x: tabela(*x).fieldnames, [(n, a) for a in ANOS for n in ("votacoesVotos", "votacoes", "votacoesOrientacoes", "proposicoesAutores", "proposicoes")], 6)
    ler = lambda n, a: csv.DictReader(open(TMP / f"{n}-{a}.csv", encoding="utf-8-sig"), delimiter=";")
    em = js(f"{CAM}api/v2/deputados?siglaUf=MG&itens=100")["dados"]; eleitos = {x["id"] for x in em}
    votos, placar, gov = collections.defaultdict(dict), collections.defaultdict(collections.Counter), {}
    for a in ANOS:
        for r in ler("votacoesVotos", a):
            letra = {"Sim": "S", "Não": "N", "Abstenção": "A", "Obstrução": "O"}.get(r["voto"], "X")
            placar[r["idVotacao"]][letra] += 1
            if int(r["deputado_id"]) in eleitos: votos[r["idVotacao"]][int(r["deputado_id"])] = letra
        for r in ler("votacoesOrientacoes", a):
            if r["siglaBancada"].lower().startswith("gov"): gov[r["idVotacao"]] = {"Sim": "S", "Não": "N"}.get(r["orientacao"], "")
    texto = re.compile(r"^\s*(Aprovad|Rejeitad)[oa]s?,?\s+(em (primeiro|segundo) turno,\s+)?[oa]s?\s+(texto-base d[oa]\s+)?(Projeto de Lei|Proposta de Emenda|Medida Provisória|Substitutivo|Subemenda Substitutiva|Emenda Aglutinativa Substitutiva)", re.I)
    ultima, nominais = {}, 0
    for a in ANOS:
        for r in ler("votacoes", a):
            if r["siglaOrgao"] == "PLEN" and r["data"] >= INICIO and texto.search(r["descricao"]) and "Decreto Legislativo" not in r["descricao"][:200] and "Projeto de Resolução" not in r["descricao"][:200]:
                k = r["id"].split("-")[0]
                if sum(placar[r["id"]].values()) > 50:
                    if (r["dataHoraRegistro"], r["id"]) > ultima.get(k, ("", ""))[:2]: ultima[k] = (r["dataHoraRegistro"], r["id"], r)
                else: ultima.setdefault(k, ("", "", None))
    sem = sum(x[2] is None for x in ultima.values())
    boas = {k: x[2] for k, x in ultima.items() if x[2]}
    def materia(k):
        q = js(f"{CAM}api/v2/proposicoes/{k}")["dados"]
        sig, num, ano = q["siglaTipo"], q["numero"], q["ano"]
        if sig not in ("PL", "PLP", "PEC", "MPV"):
            m = re.search(r"Medida Provisória n[º°]?\s*([\d.]+)[,/]?\s*(?:de\s+)?(\d{4})", boas[k]["descricao"]) or re.search(r"Medida Provisória nº\s*([\d.]+),? de .*?de (\d{4})", q["ementa"])
            if m: sig, num, ano = "MPV", int(m[1].replace(".", "")), m[2]
        em_ = re.sub(r"^Submete à apreciação do Congresso Nacional,? o texto da Medida Provisória.*?, que [“\"']?", "", q["ementa"]).strip("“”\"'. ")
        return k, f"{sig} {milhar(num)}/{ano}", em_
    votacoes = []
    for k, r, e in varios(materia, boas):
        x = boas[k]; n = placar[x["id"]]
        rej = x["descricao"].strip().lower().startswith("rejeitad")
        turno = re.search(r"em (primeiro|segundo) turno", x["descricao"][:80])
        votacoes.append({"r": r, "t": frase(e), "d": x["data"], "res": ("Rejeitado" if rej else "Aprovado") + (f" em {'1º' if turno[1] == 'primeiro' else '2º'} turno" if turno else ""), "pl": f"{n['S']} a {n['N']}" + (f", com {n['A']} {'abstenção' if n['A'] == 1 else 'abstenções'}" if n["A"] else ""),
            "u": f"https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao={k}", "gov": gov.get(x["id"], ""), "v": votos[x["id"]], "sn": (n["S"], n["N"])})
    # projetos próprios
    autores, n_aut = collections.defaultdict(list), collections.Counter()
    for a in ANOS:
        for r in ler("proposicoesAutores", a):
            if r["proponente"] != "1": continue
            n_aut[r["idProposicao"]] += 1
            if r["idDeputadoAutor"] and int(r["idDeputadoAutor"]) in eleitos: autores[r["idProposicao"]].append((int(r["idDeputadoAutor"]), r["ordemAssinatura"]))
    projetos = collections.defaultdict(list); vistos = set()
    # A Câmara às vezes troca o despacho e o número da lei some: nesse caso, vale o que já estava gravado.
    antes = AQUI / "busca-federais.json"
    leis = {x[6].split("=")[-1]: x[3] for x in json.loads(antes.read_text(encoding="utf-8")) if x[3].startswith("Virou lei (")} if antes.exists() else {}
    for a in ANOS:
        for r in ler("proposicoes", a):
            if r["id"] not in autores or r["id"] in vistos or r["siglaTipo"] not in ("PL", "PLP", "PEC") or r["dataApresentacao"] < INICIO: continue
            vistos.add(r["id"]); s, desp = r["ultimoStatus_descricaoSituacao"], r["ultimoStatus_despacho"]
            m = re.search(r"Lei (?:Ordinária|Complementar) (?:n[º°] )?([\d.]+)/(\d{4})", desp)
            if s.startswith("Transformad"): sit, st = "lei", f"Virou lei ({milhar(m[1].replace('.', ''))}/{m[2]})" if m else leis.get(r["id"], "Virou lei")
            elif re.match(r"(Arquivad|Retirad|Devolvid|Vetado totalmente|Perdeu)", s): sit, st = "fora", s
            elif s.startswith("Tramitando em Conjunto"): sit, st = "and", "Tramita junto com projeto parecido"
            else: sit, st = "and", s or "Em tramitação"
            rot = f"{r['siglaTipo']} {milhar(r['numero'])}/{r['ano']}"
            for k, ordem in autores[r["id"]]:
                if r["siglaTipo"] == "PEC" and ordem != "1": continue
                projetos[k].append({"r": rot, "t": titulo(rot, "federais") or frase(r["ementa"]), "d": r["dataApresentacao"][:10], "s": sit, "st": st, "n": n_aut[r["id"]], "u": f"https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao={r['id']}"})
    # cargos
    mesa = {x["id"]: x["titulo"] for x in js(f"{CAM}api/v2/orgaos/4/membros?itens=50")["dados"] if (x["dataFim"] or "9999") >= HOJE}
    lider, p = collections.defaultdict(list), 1
    while True:
        L = js(f"{CAM}api/v2/legislaturas/{LEGISLATURA}/lideres?itens=100&pagina={p}")["dados"]
        for x in L:
            if (x["dataFim"] or "9999") >= HOJE and x["parlamentar"]["id"] in eleitos: lider[x["parlamentar"]["id"]].append([x["titulo"].replace("-Líder", "-líder"), bancada(x["bancada"]["nome"])])
        if len(L) < 100: break
        p += 1
    def perfil(x):
        k = x["id"]; q = js(f"{CAM}api/v2/deputados/{k}")["dados"]; u = q["ultimoStatus"]; com = []
        for c in js(f"{CAM}api/v2/deputados/{k}/orgaos?dataInicio={INICIO}&itens=100&ordem=DESC&ordenarPor=dataInicio")["dados"]:
            if (c["dataFim"] or "9999")[:10] >= HOJE and c["titulo"] != "Suplente" and c["idOrgao"] not in (4, 180): com.append([{"Titular": "Membro"}.get(c["titulo"], c["titulo"]), c["nomePublicacao"] or c["nomeOrgao"]])
        prof = [y["titulo"] for y in js(f"{CAM}api/v2/deputados/{k}/profissoes")["dados"] if y["titulo"]]
        bio = ". ".join(filter(None, [bio_prof(dict.fromkeys(prof[:2])).capitalize(), f"Natural de {q['municipioNascimento']} ({q['ufNascimento']})" if q["municipioNascimento"] else ""]))
        pt = partido(x["siglaPartido"])
        return {"id": k, "nome": x["nome"], "completo": nome_proprio(q["nomeCivil"]), "sexo": q["sexo"], "partido": pt, "partidoNome": nome_partido(pt), "foto": foto("federais", k, x["urlFoto"]), "url": f"https://www.camara.leg.br/deputados/{k}",
            "bio": bio + "." if bio else "", "suplente": u["condicaoEleitoral"] in ("Suplente", "Efetivado"), "desde": (u["data"] or "")[:10], "mesa": mesa.get(k, ""), "funcoes": lider.get(k, []) + funcoes(com)}
    perfis = varios(perfil, em)
    fechar_votos("federais", perfis, votacoes)
    gravar("federais", {"semNome": sem, "perfis": perfis, "votacoes": votacoes}, projetos, {"perfis": 48, "votacoes": 120})

# ---------- Senado ----------
SEN = "https://legis.senado.leg.br/dadosabertos/"
def senadores():
    em = [x for x in js(f"{SEN}senador/lista/atual.json")["ListaParlamentarEmExercicio"]["Parlamentares"]["Parlamentar"] if x["IdentificacaoParlamentar"].get("UfParlamentar") == "MG"]
    eleitos = {int(x["IdentificacaoParlamentar"]["CodigoParlamentar"]) for x in em}
    ultima, sem = {}, 0
    fora = re.compile(r"Requerimento|destacad|Emendas? n[º°s]+ ?\d+(?! ?\(Substitutivo)|Art\.|Expressão|do art|§", re.I)
    for L in varios(lambda a: js(f"{SEN}votacao?dataInicio={max(INICIO, f'{a}-01-01')}&dataFim={a}-12-31"), ANOS, 4):
        for v in L:
            if v["sigla"] not in ("PL", "PLP", "PEC", "MPV", "PLC", "PLS") or v["votacaoSecreta"] == "S" or fora.search(v["descricaoVotacao"] or ""): continue
            k = (v["dataSessao"], v["sequencialVotacao"] or 0)
            if v["idProcesso"] not in ultima or k > ultima[v["idProcesso"]][0]: ultima[v["idProcesso"]] = (k, v)
    orient = {}
    def orientacao(dia):
        try: return js(f"{SEN}plenario/votacao/orientacaoBancada/{dia.replace('-', '')}").get("votacoes") or []
        except RuntimeError: return []
    for L in varios(orientacao, sorted({v["dataSessao"][:10] for _, v in ultima.values()})):
        for v in L:
            for o in v.get("orientacoesLideranca") or []:
                if o["partido"] == "Governo": orient[v["sequencialVotacao"]] = {"SIM": "S", "NÃO": "N"}.get(o["voto"].upper(), "")
    votacoes = []
    for _, v in ultima.values():
        n = collections.Counter({"Sim": "S", "Não": "N", "Abstenção": "A"}.get(x["siglaVotoParlamentar"], "X") for x in v["votos"])
        m = re.match(r"(\w+) (\d+)/(\d{4})", v["identificacao"])
        turno = "2º" if re.search(r"2º turno|segundo turno|turno suplementar", v["descricaoVotacao"], re.I) else "1º" if re.search(r"1º turno|primeiro turno", v["descricaoVotacao"], re.I) else ""
        votacoes.append({"r": f"{m[1]} {milhar(m[2])}/{m[3]}", "t": frase(v["ementa"]), "d": v["dataSessao"][:10], "res": ("Aprovado" if v["resultadoVotacao"] == "A" else "Rejeitado") + (f" em {turno} turno" if turno and m[1] == "PEC" else ""), "pl": f"{n['S']} a {n['N']}" + (f", com {n['A']} {'abstenção' if n['A'] == 1 else 'abstenções'}" if n["A"] else ""),
            "u": f"https://www25.senado.leg.br/web/atividade/materias/-/materia/{v['codigoMateria']}", "gov": orient.get(v["sequencialVotacao"], ""), "sn": (n["S"], n["N"]),
            "v": {x["codigoParlamentar"]: {"Sim": "S", "Não": "N", "Abstenção": "A", "P-OD": "O"}.get(x["siglaVotoParlamentar"], "X") for x in v["votos"] if x["codigoParlamentar"] in eleitos}})
    lid = js(f"{SEN}composicao/lideranca")
    perfis, projetos = [], {}
    for x in em:
        i, man = x["IdentificacaoParlamentar"], x["Mandato"]; k = int(i["CodigoParlamentar"])
        b = js(f"{SEN}senador/{k}.json")["DetalheParlamentar"]["Parlamentar"].get("DadosBasicosParlamentar", {})
        com = {}
        for c in lista((js(f"{SEN}senador/{k}/comissoes.json")["MembroComissaoParlamentar"]["Parlamentar"].get("MembroComissoes") or {}).get("Comissao")):
            n = c["IdentificacaoComissao"]["NomeComissao"]
            if not c.get("DataFim") and c["DescricaoParticipacao"] == "Titular" and re.match(r"(Comissão|CPI|Conselho de Ética|Subcomissão)", n): com[n] = "Membro"
        for c in lista((js(f"{SEN}senador/{k}/cargos.json")["CargoParlamentar"]["Parlamentar"].get("Cargos") or {}).get("Cargo")):
            if not c.get("DataFim") and re.match(r"(Comissão|CPI|Conselho de Ética|Subcomissão)", c["IdentificacaoComissao"]["NomeComissao"]): com[c["IdentificacaoComissao"]["NomeComissao"]] = c["DescricaoCargo"].capitalize()
        fl = [[re.sub(r" d[oa] (Senado Federal|Congresso Nacional)$", "", l["descricaoTipoLideranca"]).replace("Vice-Líder", "Vice-líder"), l.get("nomePartido") or l.get("nomeBloco") or l["descricaoTipoUnidadeLideranca"]] for l in lid if l["casa"] in ("SF", "CN") and l.get("codigoParlamentar") == k and not l.get("dataFim")]
        prof = [y["NomeProfissao"] for y in lista((js(f"{SEN}senador/{k}/profissao.json").get("ProfissaoParlamentar", {}).get("Parlamentar", {}).get("Profissoes") or {}).get("Profissao"))]
        ex = max(lista(man["Exercicios"]["Exercicio"]), key=lambda e: e["DataInicio"])
        pt = partido(i["SiglaPartidoParlamentar"]); bio = ". ".join(filter(None, [", ".join(prof[:2]).capitalize(), f"Natural de {b['Naturalidade']} ({b['UfNaturalidade']})" if b.get("Naturalidade") else ""]))
        fim = man["SegundaLegislaturaDoMandato"]["DataFim"]
        perfis.append({"id": k, "nome": i["NomeParlamentar"], "completo": i["NomeCompletoParlamentar"], "sexo": i["SexoParlamentar"][0], "partido": pt, "partidoNome": nome_partido(pt), "foto": foto("senadores", k, i["UrlFotoParlamentar"].replace("http:", "https:")),
            "url": f"https://www25.senado.leg.br/web/senadores/senador/-/perfil/{k}", "bio": (CUR["bios"].get(f"senadores-{k}") or (bio + ". " if bio else "")) + f"Mandato até janeiro de {fim[:4]}." + CUR["notas"].get(f"senadores-{k}", ""), "suplente": "Suplente" in man["DescricaoParticipacao"], "titular": (man.get("Titular") or {}).get("NomeParlamentar", ""), "desde": ex["DataInicio"], "mesa": "",
            "funcoes": fl + funcoes([[c, n] for n, c in com.items()])})
        projetos[k] = []
        for q in js(f"{SEN}processo?codigoParlamentarAutor={k}"):
            m = re.match(r"(PL|PLP|PEC) (\d+)/(\d{4})", q["identificacao"])
            aut = q["autoria"].split(", Senador")
            if not m or q["dataApresentacao"] < INICIO or (m[1] == "PEC" and chave(i["NomeParlamentar"]) not in chave(aut[0])): continue
            s = q.get("situacaoAtual") or "EM TRAMITAÇÃO"; r = f"{m[1]} {milhar(m[2])}/{m[3]}"
            sit = "lei" if "NORMA JUR" in s else "and" if q["tramitando"] == "Sim" or "REMETIDA À CÂMARA" in s else "fora"
            st = {"RETIRADA PELO AUTOR": "Retirado por quem propôs", "REMETIDA À CÂMARA DOS DEPUTADOS": "Aprovado no Senado, foi para a Câmara", "PREJUDICADA": "Prejudicado (perdeu o objeto)"}.get(s, "Virou lei" if sit == "lei" else s.capitalize().replace("plenário", "Plenário"))
            projetos[k].append({"r": r, "t": titulo(r, "senadores") or frase(q["ementa"]), "d": q["dataApresentacao"], "s": sit, "st": st, "n": len(aut), "u": f"https://www25.senado.leg.br/web/atividade/materias/-/materia/{q['codigoMateria']}"})
    fechar_votos("senadores", perfis, votacoes)
    gravar("senadores", {"semNome": sem, "perfis": perfis, "votacoes": votacoes}, projetos, {"perfis": 3, "votacoes": 60})

if __name__ == "__main__":
    erros = 0
    for casa in sys.argv[1:] or ["estaduais", "federais", "senadores"]:
        try: {"estaduais": estaduais, "federais": federais, "senadores": senadores}[casa]()
        except Exception as e:
            erros += 1; print(f"{casa}: NÃO atualizado: {type(e).__name__}: {e}", file=sys.stderr)
            if "-v" in sys.argv or sys.flags.dev_mode: raise
    subprocess.run(["rm", "-rf", str(TMP)])
    sys.exit(1 if erros else 0)
