"""Faixa "Últimas" do Observatório da Política Mineira.

Lê os feeds RSS de portais mineiros e buscas do Google Notícias, guarda só as
manchetes que batem com os temas das abas do site e grava ultimas.json
(título, link, fonte, hora e aba). Roda no GitHub Actions a cada 5 minutos.
Só usa a biblioteca padrão do Python.

Uso: python ultimas.py <json anterior ou ""> <json de saída>
"""
import email.utils
import html
import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone

UA = "Mozilla/5.0 (compatible; ObservatorioPoliticaMineira/1.0; +https://andredpadua.github.io/observatorio-de-minas-gerais/)"
JANELA = timedelta(hours=36)
MAXIMO = 40
POR_FEED = 8  # por rodada, para uma busca não tomar a faixa inteira


def gnews(q, dias=1):
    return "https://news.google.com/rss/search?" + urllib.parse.urlencode(
        {"q": f"{q} when:{dias}d", "hl": "pt-BR", "gl": "BR", "ceid": "BR:pt-419"})


# (url, nome da fonte ou None para usar a <source> do item, o feed já é de MG?)
# Estado de Minas, O Tempo e Itatiaia não abrem RSS para robôs; chegam pelas buscas do Google Notícias.
FEEDS = [
    ("https://g1.globo.com/rss/g1/mg/minas-gerais/", "g1 Minas", True),
    ("https://g1.globo.com/rss/g1/mg/sul-de-minas/", "g1 Sul de Minas", True),
    ("https://www.agenciaminas.mg.gov.br/rss", "Agência Minas", True),
    (gnews('Cleitinho governador'), None, True),
    (gnews('"Minas Gerais" (dívida OR Propag OR "recuperação fiscal")'), None, False),
    (gnews('"Minas Gerais" (mineração OR mineradora OR barragem OR minério)'), None, False),
    (gnews('"Minas Gerais" (indústria OR fábrica OR siderúrgica OR Fiemg)'), None, False),
    (gnews('"Minas Gerais" (ICMS OR IPVA OR arrecadação OR orçamento)'), None, False),
    (gnews('"Minas Gerais" (Cemig OR Copasa OR tarifa OR "conta de luz")'), None, False),
    (gnews('"Minas Gerais" (MPMG OR Gaeco OR corrupção OR desvio OR improbidade)'), None, False),
    (gnews('"Minas Gerais" (Sejusp OR "segurança pública" OR facção OR presídio)'), None, False),
    (gnews('ALMG Assembleia Legislativa Minas'), None, True),
    (gnews('Lavras MG prefeitura OR câmara'), None, False),
]


def sem_acento(t):
    return "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn").lower()


# Temas das abas, em ordem de prioridade (a primeira que bater vale).
TEMAS = [
    ("lavras", r"(\blavras\b|\blavrense).*(prefeit|camara|vereador|municip|saneamento|copasa|obra|licita|eleic|deputad|projeto)|"
               r"(prefeit|camara|vereador|municip|saneamento|copasa|obra|licita|deputad|projeto).*\blavras\b"),
    ("corrupcao", r"corrup|desvio de (dinheiro|verba|recurso)|improbidade|gaeco|propina|lavagem de dinheiro|"
                  r"peculato|superfaturamento|fraudes? (em|na|nas|no|nos|de) (licita|contrat|prefeitura)|"
                  r"tce-?mg|tribunal de contas|\bcge\b|controladoria|operacao .*(pf|policia federal|mpmg|ministerio publico)"),
    ("divida", r"divida (de minas|do estado|publica|mineira)|propag|recuperacao fiscal|\brrf\b|tesouro nacional|"
               r"dividas dos estados|federalizacao|codemig|codemge|privatizacao da (cemig|copasa)"),
    ("cleitinho", r"cleitinho|governador|vice-governador|governo de minas|governo mineiro|governo do estado|"
                  r"luis eduardo falcao|cidade administrativa|palacio (tiradentes|da liberdade)|secretari[oa] de estado"),
    ("mineracao", r"minera|minerio|\bcfem\b|\banm\b|barragem|barragens|samarco|\bcsn\b|vale s\.?a|"
                  r"mineradora vale|da vale\b|\blitio\b|terras raras|niobio|grafite|preco do ouro|garimp|rejeito"),
    ("industria", r"industria(l|is)?\b|\bfabricas?\b|\bfiemg\b|siderurgi|metalurgi|usiminas|gerdau|arcelormittal|stellantis|\bbyd\b|"
                  r"montadora|refinaria|\bregap\b|distrito industrial|tarifaco|polo automotivo"),
    ("impostos", r"\bicms\b|arrecadacao (do estado|estadual|de impostos|de tributos|de icms|recorde|mineira)|orcamento (do estado|estadual|de minas|de 20)|\bloa\b|\bldo\b|reforma tributaria|\bibs\b|imposto|tribut|"
                 r"fundeb|cota-parte|repasse|fazenda estadual|\bsef\b|receita estadual|beneficio fiscal|incentivo fiscal"),
    ("bolso", r"\bipva\b|cemig|copasa|tarifa|conta de (luz|agua|energia)|passagem de onibus|combustive|gasolina|diesel|etanol|"
              r"salario minimo|bolsa familia|pe-de-meia|\binss\b|escala 6x1|\biptu\b|inflacao|\bipca\b|cesta basica|"
              r"aluguel|reajuste|piso salarial|13o salario|decimo terceiro"),
    ("seguranca", r"sejusp|seguranca publica|faccao|faccoes|presidio|penitenciaria|sistema prisional|\bpcc\b|comando vermelho|"
                  r"policia militar|policia civil|\bpmmg\b|\bpcmg\b|indice de (homicidio|criminalidade)|crimes violentos|"
                  r"operacao policial|milicia|trafico de (drogas|armas)"),
]
TEMAS = [(k, re.compile(p)) for k, p in TEMAS]

# Para feeds que não são só de Minas: a manchete precisa citar Minas.
MG = re.compile(r"\bminas\b|mineir|\bmg\b|belo horizonte|\bbh\b|\balmg\b|cleitinho|cemig|copasa|lavras|"
                r"juiz de fora|uberlandia|contagem|betim|montes claros|ipatinga|uberaba|"
                r"brumadinho|mariana|itabira|congonhas|ouro preto|quadrilatero")

# Assuntos fora dos temas do site, mesmo quando uma palavra bate.
FORA = re.compile(r"futebol|cruzeiro|atletico|america-mg|campeonato|brasileirao|libertadores|novela|\bbbb\b|"
                  r"horoscopo|receita de|show\b|festival|loteria|mega-sena|quina|previsao do tempo|"
                  r"acidente (de|na|no) (transito|br|rodovia)|batida|capotou|atropel|\braios?\b|tempestade|apreens(ao|oes) de drogas")


def baixar(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/rss+xml, application/xml, text/xml, */*"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read()


def texto(el, tag):
    x = el.find(tag)
    return (x.text or "").strip() if x is not None and x.text else ""


def limpar(t):
    t = html.unescape(re.sub(r"<[^>]+>", "", t or ""))
    return re.sub(r"\s+", " ", t).strip()


def data_item(it):
    for tag in ("pubDate", "{http://purl.org/dc/elements/1.1/}date", "{http://www.w3.org/2005/Atom}updated",
                "{http://www.w3.org/2005/Atom}published"):
        v = texto(it, tag)
        if not v:
            continue
        try:
            d = email.utils.parsedate_to_datetime(v)
        except (TypeError, ValueError):
            try:
                d = datetime.fromisoformat(v.replace("Z", "+00:00"))
            except ValueError:
                continue
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone(timedelta(hours=-3)))
        return d.astimezone(timezone.utc)
    return None


def itens_do_feed(raw):
    root = ET.fromstring(raw)
    A = "{http://www.w3.org/2005/Atom}"
    for it in root.iter("item"):
        src = it.find("source")
        yield texto(it, "title"), texto(it, "link"), (src.text or "").strip() if src is not None and src.text else "", data_item(it), texto(it, "description")
    for it in root.iter(A + "entry"):
        lk = it.find(A + "link")
        yield texto(it, A + "title"), lk.get("href", "") if lk is not None else "", "", data_item(it), texto(it, A + "summary")


def chave(titulo):
    return re.sub(r"[^a-z0-9]+", " ", sem_acento(titulo)).strip()


def palavras(k):
    out = set()
    for w in k.replace("minas gerais", "minas").split():
        w = {"mg": "minas"}.get(w, w)
        if len(w) > 3 or any(c.isdigit() for c in w):
            out.add(w[:-1] if w.endswith("s") and len(w) > 4 else w)
    return out


def parecida(k, chaves):
    """Mesma notícia em outro veículo: muitas palavras do título em comum."""
    a = palavras(k)
    for c in chaves:
        b = palavras(c)
        if a and b and len(a & b) / min(len(a), len(b)) >= 0.5:
            return True
    return False


def classificar(titulo, desc, so_mg):
    t = sem_acento(titulo)
    if FORA.search(t):
        return None
    if not so_mg and not MG.search(t + " " + sem_acento(desc[:300])):
        return None
    for k, rx in TEMAS:
        if rx.search(t):
            return k
    return None


def main():
    anterior, saida = sys.argv[1], sys.argv[2]
    agora = datetime.now(timezone.utc)
    vistos = {}
    try:
        with open(anterior, encoding="utf-8") as f:
            for i in json.load(f).get("itens", []):
                vistos[chave(i["titulo"])] = i
    except (OSError, ValueError, KeyError, TypeError):
        pass

    falhas = []
    for url, nome, so_mg in FEEDS:
        if "news.google" in url:
            time.sleep(1)  # buscas seguidas demais fazem o Google recusar (erro 429)
        try:
            lista = list(itens_do_feed(baixar(url)))
        except Exception as e:  # um portal fora do ar não derruba os outros
            falhas.append(f"{url[:70]}: {type(e).__name__}")
            continue
        novos = 0
        lista.sort(key=lambda x: x[3] or agora - JANELA * 2, reverse=True)
        for titulo, link, fonte, quando, desc in lista:
            if novos >= POR_FEED:
                break
            titulo, desc = limpar(titulo), limpar(desc)
            fonte = limpar(fonte) or nome or ""
            if nome is None and fonte and titulo.endswith(" - " + fonte):
                titulo = titulo[: -len(fonte) - 3].strip()
            if not titulo or not link.startswith("http") or quando is None:
                continue
            if agora + timedelta(minutes=30) < quando < agora + timedelta(hours=4):
                quando -= timedelta(hours=3)  # o g1 marca a hora de Brasília como se fosse GMT
            if quando < agora - JANELA or quando > agora + timedelta(minutes=30):
                continue
            aba = classificar(titulo, desc, so_mg)
            if not aba:
                continue
            k = chave(titulo)
            if k in vistos or parecida(k, vistos):
                continue
            vistos[k] = {"titulo": titulo, "url": link, "fonte": fonte, "data": quando.strftime("%Y-%m-%dT%H:%M:%SZ"), "aba": aba}
            novos += 1
        print(f"{novos:3d} novas  {len(lista):3d} no feed  {nome or url[:80]}")
        if nome and not novos:
            for x in lista[:3]:
                print("      exemplo:", x[3], limpar(x[0])[:90])

    corte = (agora - JANELA).strftime("%Y-%m-%dT%H:%M:%SZ")
    itens = sorted((i for i in vistos.values() if i["data"] >= corte), key=lambda i: i["data"], reverse=True)[:MAXIMO]
    for f in falhas:
        print("falhou:", f)
    with open(saida, "w", encoding="utf-8") as f:
        json.dump({"atualizado": agora.strftime("%Y-%m-%dT%H:%M:%SZ"), "itens": itens}, f, ensure_ascii=False, indent=1)
    print(f"{len(itens)} manchetes gravadas")
    for i in itens[:15]:
        print(f"  [{i['aba']}] {i['titulo']} ({i['fonte']})")


if __name__ == "__main__":
    main()
