"""Faixa "Últimas" dos sites de cidade: uma lista de manchetes para cada uma das 12.

Junta os feeds do g1 e buscas do Google Notícias, separa as manchetes por cidade
e guarda só as de política, dinheiro público e serviços. Grava cidade-SLUG.json,
no mesmo formato do ultimas.json de Minas. Roda no mesmo laço de 5 minutos.

Uso: python ultimas_cidades.py <pasta com os arquivos anteriores> <pasta de saída>
"""
import json
import os
import re
import sys
import time
import urllib.error
from datetime import datetime, timedelta, timezone

from ultimas import baixar, chave, gnews, itens_do_feed, limpar, parecida, sem_acento

JANELA = timedelta(days=3)  # cidade menor tem menos notícia: três dias em vez de 36 horas
MAXIMO = 20
PAUSA = 3  # segundos entre buscas; tudo de uma vez faz o Google recusar (erro 429)
FORMATO = "%Y-%m-%dT%H:%M:%SZ"

# nome: como procurar no Google Notícias
# cita: expressão (sem acento) que prova que a manchete é da cidade
# fora: homônimos
# locais: veículos que só cobrem a cidade; a manchete deles pode não trazer o nome dela
CIDADES = {
    "lavras": dict(nome="Lavras", cita=r"\blavras\b|\blavrense",
                   fora=r"lavras do sul|lavras novas|lavras da mangabeira|lavras de (ouro|minerio|garimpo)|\bas lavras\b",
                   locais=r"lavras 24|jornal de lavras|prefeitura.* de lavras|camara.* de lavras|lavras\.(mg|tv)"),
    "formiga": dict(nome="Formiga", cita=r"\bformiga\b|\bformiguense",
                    fora=r"formiga[- ](de|cortadeira|gigante|argentina|atomica|lava)|picada|inseto|antartida",
                    locais=r"ultimas noticias|prefeitura.* de formiga|camara.* de formiga|formiga\.mg|o pergaminho"),
    "belo-horizonte": dict(nome="Belo Horizonte", cita=r"belo horizonte|\bbh\b|\bpbh\b|belo-horizontin",
                           fora=r"$^", locais=r"prefeitura de belo horizonte|\bcmbh\b|camara municipal de belo horizonte"),
    "uberlandia": dict(nome="Uberlândia", cita=r"\buberlandia\b|\buberlandense", fora=r"$^",
                       locais=r"diario de uberlandia|prefeitura.* de uberlandia|camara.* de uberlandia"),
    "contagem": dict(nome="Contagem", cita=r"\bcontagem\b(?! (de|dos|das|regressiva|do|da|oficial|manual|final|populacional|paralela|publica|recorde)\b)|"
                                          r"(prefeitura|prefeita|camara|vereador(a|es)?|cidade|moradores) de contagem",
                     fora=r"\b(a|na|da|nova|em) contagem (de|dos|das|regressiva)\b|contagem regressiva|\b(a|na|uma|nova) contagem\b",
                     locais=r"prefeitura.* de contagem|camara.* de contagem"),
    "juiz-de-fora": dict(nome="Juiz de Fora", cita=r"juiz de fora|\bjf\b|juiz-?forano|juiz-?forana", fora=r"$^",
                         locais=r"tribuna de minas|acessa\.com|prefeitura.* de juiz de fora|camara.* de juiz de fora"),
    "montes-claros": dict(nome="Montes Claros", cita=r"montes claros|\bmoc\b|montes-?clarense", fora=r"montes claros de goias",
                          locais=r"prefeitura.* de montes claros|camara.* de montes claros"),
    "betim": dict(nome="Betim", cita=r"\bbetim\b|\bbetinense", fora=r"$^",
                  locais=r"o tempo betim|prefeitura.* de betim|camara.* de betim"),
    "uberaba": dict(nome="Uberaba", cita=r"\buberaba\b|\buberabense", fora=r"curitiba|bairro uberaba|lagoa uberaba",
                    locais=r"\bjm online\b|jornal de uberaba|prefeitura.* de uberaba|camara.* de uberaba"),
    "ribeirao-das-neves": dict(nome="Ribeirão das Neves", cita=r"ribeirao das neves|\bnevense", fora=r"$^",
                               locais=r"ribeiraodasneves\.net|prefeitura.* de ribeirao das neves|camara.* de ribeirao das neves"),
    "governador-valadares": dict(nome="Governador Valadares", cita=r"governador valadares|\bvaladares\b|\bvaladarense", fora=r"$^",
                                 locais=r"diario do rio doce|prefeitura.* de governador valadares|camara.* de governador valadares"),
    "divinopolis": dict(nome="Divinópolis", cita=r"\bdivinopolis\b|\bdivinopolitan", fora=r"divinopolis (de goias|do tocantins)|divinopolis-?\(?(go|to)\b",
                        locais=r"prefeitura.* de divinopolis|camara.* de divinopolis|portal gerais|divinews"),
}
for c in CIDADES.values():
    for k in ("cita", "fora", "locais"):
        c[k] = re.compile(c[k])

G1 = ["minas-gerais", "sul-de-minas", "triangulo-mineiro", "zona-da-mata", "centro-oeste", "vales-mg", "grande-minas"]

# Uma busca cobre várias cidades: o Google recusa (erro 429) quem faz umas vinte seguidas.
# Cidades de muito noticiário ficam sozinhas, para não tomar o lugar das outras.
GRUPOS = [
    ["lavras", "formiga", "montes-claros", "ribeirao-das-neves"],
    ["divinopolis", "governador-valadares", "betim"],
    ["uberlandia", "uberaba", "contagem"],
    ["juiz-de-fora"],
    ["belo-horizonte"],
]
# A primeira busca roda sempre, para todos os grupos; das outras, duas por volta, em rodízio.
SEMPRE = "(prefeitura OR prefeito OR prefeita OR câmara OR vereador OR vereadores)"
REVEZA = [
    "(obra OR licitação OR orçamento OR IPTU OR ônibus OR tarifa OR concurso)",
    "(saúde OR UPA OR hospital OR escola OR creche OR saneamento OR Copasa)",
    "(\"Ministério Público\" OR MPMG OR justiça OR deputado OR investigação OR emenda)",
]

# Temas, em ordem de prioridade (o primeiro que bater vale). As chaves são as abas dos sites de cidade.
TEMAS = [(k, re.compile(p)) for k, p in [
    ("camara", r"\bcamara\b|vereador|\bcpi\b|projeto de lei|plenario|cassacao|cassad[oa]|mesa diretora|legislativo"),
    ("dinheiro", r"licita|pregao|orcamento (de 20|municipal|da (cidade|prefeitura|saude|educacao))|(aprova|vota|veta|sanciona|projeto de|projeto do|lei do)( o)? orcamento|\bloa\b|\bldo\b|\bverbas?\b|recursos? (federa|estadua|para)|r\$ ?[\d.,]+ (mi|bi)|emendas? parlamentar|"
                 r"tribunal de contas|\btce\b|improbidade|corrup|superfatur|desvio de|\bmpmg\b|ministerio publico|gaeco|"
                 r"\biptu\b|\bissqn?\b|\bitbi\b|imposto|taxa de|divida|arrecadacao (de imposto|de tribut|municipal|propria)|contas publicas"),
    ("prefeitura", r"prefeit|secretari[oa]|municipi|municipal|servidor(es)? public|concurso publico|decreto"),
    ("demandas", r"onibus|tarifa|passagem|transporte (coletivo|publico)|copasa|codau|\bdmae\b|\bsaae\b|\bcesama\b|saneamento|esgoto|falta d.agua|abastecimento|"
                 r"\bupas?\b|\bubs\b|posto de saude|hospita|\bsus\b|vacina|dengue|escolas? (municipa|estadua|publica)|passe escolar|rede (municipal|estadual)|creche|moradia|casas populares|"
                 r"\bobras?\b|pavimenta|asfalto|viaduto|\bponte\b|coleta de lixo|aterro|defesa civil|calamidade|situacao de emergencia|\bgreve\b"),
    ("hoje", r"deputad|eleic|candidat|governador|cleitinho|senador|partido|politic"),
]]
# "Governador Valadares" não é o governador.
NOME_GV = re.compile(r"governador valadares")

FORA = re.compile(
    r"futebol|cruzeiro|atletico|\bgalo\b|america-mg|campeonato|brasileirao|libertadores|copinha|\bvolei|basquete|\btupi\b|tupynambas|novela|\bbbb\b|"
    r"horoscopo|receita de|\bshows?\b|festival|loteria|loto(facil|mania)|mega-sena|quina\b|\bbanda\b|recital|corrida de rua|\brunners\b|\btreino\b|campanha solidaria|brinquedos|condominio|formand[oa]s|previsao do tempo|\braios?\b|"
    r"acidente|batida|capot|atropel|colisao|motociclista|assassin|homicidio|feminicidio|esfaque|baleado|a tiros|morre\b|morto a|encontrad[oa] mort|"
    r"trafico|drogas|maconha|cocaina|furt(o|ad)|roub(o|ad)|assalt|estupr|agredid|agressao|preso (com|por|suspeito|apos)|presa (com|por|suspeita|apos)|"
    r"vagas? de (emprego|estagio)|vaga de|o que abre e fecha|abre e fecha|promocao|black friday|onde (comer|comprar)|restaurante|vestibular|"
    r"influenciador|famos[oa]s?\b|celebridade|papai noel|cantata")


# Fontes que não são notícia do dia: fichas de candidatos antigos, redes sociais, concursos,
# e portais que republicam matéria velha com data nova.
FONTES_FORA = re.compile(r"cbn amazonia|instagram|facebook|youtube|tiktok|qconcursos|estrategia concursos|gran cursos|"
                         r"prensa mercosur|bh 24 horas|jusbrasil|linkedin")


def temas(titulo):
    t = NOME_GV.sub("valadares", sem_acento(titulo))
    if len(t) > 180 or FORA.search(t):  # título enorme é legenda de rede social
        return None
    return next((k for k, rx in TEMAS if rx.search(t)), None)


def da_cidade(slug, titulo, fonte):
    c, t = CIDADES[slug], sem_acento(titulo)
    if FONTES_FORA.search(sem_acento(fonte)):
        return False
    if c["fora"].search(t):
        return False
    if c["cita"].search(t):
        return True
    if not c["locais"].search(sem_acento(fonte)):
        return False
    # Veículo da cidade sem citar o nome: só ato de prefeitura ou câmara, e de nenhuma outra cidade.
    if any(o["cita"].search(t) for s, o in CIDADES.items() if s != slug):
        return False
    return bool(re.search(r"\bcamara (aprova|vota|rejeita|municipal|derruba|mantem)|vereador|\bcpi\b|\bprefeit(ura|o|a)\b(?! de )", t))


class Recusado(Exception):
    """O Google pediu para parar (erro 429): as buscas desta volta terminam aqui."""


def colher(url, nome, agora, falhas):
    try:
        lista = list(itens_do_feed(baixar(url)))
    except urllib.error.HTTPError as e:
        falhas.append(f"{url[:110]}: {e}")
        if e.code in (429, 503) and "news.google" in url:
            raise Recusado
        return []
    except Exception as e:  # uma busca fora do ar não derruba as outras
        falhas.append(f"{url[:110]}: {type(e).__name__} {e}")
        return []
    out = []
    for titulo, link, fonte, quando, _ in lista:
        titulo = limpar(titulo)
        fonte = limpar(fonte) or nome or ""
        if nome is None and fonte and titulo.endswith(" - " + fonte):
            titulo = titulo[: -len(fonte) - 3].strip()
        if not titulo or not link.startswith("http") or quando is None:
            continue
        if agora + timedelta(minutes=30) < quando < agora + timedelta(hours=4):
            quando -= timedelta(hours=3)  # o g1 marca a hora de Brasília como se fosse GMT
        if agora - JANELA <= quando <= agora + timedelta(minutes=30):
            out.append((quando, titulo, link, fonte))
    return out


def anteriores(pasta, slug, corte):
    try:
        with open(os.path.join(pasta, f"cidade-{slug}.json"), encoding="utf-8") as f:
            itens = json.load(f)["itens"]
        # Passa de novo pelos filtros: uma correção nas regras limpa também o que já estava na lista.
        return [i for i in itens if i["data"] >= corte and temas(i["titulo"]) and da_cidade(slug, i["titulo"], i["fonte"])]
    except (OSError, ValueError, KeyError, TypeError):
        return []


def main():
    antes, saida = sys.argv[1], sys.argv[2]
    detalhes = os.environ.get("DETALHES") == "1"
    os.makedirs(saida, exist_ok=True)
    agora = datetime.now(timezone.utc)
    corte = (agora - JANELA).strftime(FORMATO)
    vez = int(agora.timestamp() // 300)
    falhas, comum = [], []
    for r in G1:
        comum += colher(f"https://g1.globo.com/rss/g1/mg/{r}/", "g1", agora, falhas)

    rodizio = [(g, r) for r in REVEZA for g in GRUPOS]
    n = len(rodizio)
    # Cada volta começa por um grupo diferente: se o Google recusar no meio, a próxima cobre os que faltaram.
    buscas = [(GRUPOS[(vez + i) % len(GRUPOS)], SEMPRE) for i in range(len(GRUPOS))]
    buscas += [rodizio[vez * 2 % n], rodizio[(vez * 2 + 1) % n]]
    for grupo, termos in buscas:
        nomes = " OR ".join(f'"{CIDADES[s]["nome"]}"' for s in grupo)
        time.sleep(PAUSA)
        try:
            comum += colher(gnews(f"({nomes}) {termos}", JANELA.days), None, agora, falhas)
        except Recusado:
            break

    for slug, c in CIDADES.items():
        achados = comum
        vistos = {chave(i["titulo"]): i for i in anteriores(antes, slug, corte)}
        novos, recusados = 0, []
        for quando, titulo, link, fonte in sorted(achados, key=lambda x: x[0], reverse=True):
            aba = temas(titulo)
            if not aba or not da_cidade(slug, titulo, fonte):
                recusados.append(f"{titulo} ({fonte})")
                continue
            k = chave(titulo)
            # O nome da cidade está em quase todas: fora da conta de palavras em comum.
            nome = chave(c["nome"])
            if k in vistos or parecida(k.replace(nome, " "), [v.replace(nome, " ") for v in vistos]):
                continue
            vistos[k] = {"titulo": titulo, "url": link, "fonte": fonte, "data": quando.strftime(FORMATO), "aba": aba}
            novos += 1
        itens = sorted(vistos.values(), key=lambda i: i["data"], reverse=True)[:MAXIMO]
        destino = os.path.join(saida, f"cidade-{slug}.json")
        with open(destino + ".parte", "w", encoding="utf-8") as f:
            json.dump({"atualizado": agora.strftime(FORMATO), "itens": itens}, f, ensure_ascii=False, indent=1)
        os.replace(destino + ".parte", destino)  # se a coleta for interrompida, nunca fica um arquivo pela metade
        print(f"{slug}: {novos} novas, {len(itens)} na lista")
        if detalhes:
            for i in itens:
                print(f"   + {i['data'][5:16]} [{i['aba']}] {i['titulo']} ({i['fonte']})")
            for r in list(dict.fromkeys(recusados))[:200]:
                if CIDADES[slug]["cita"].search(sem_acento(r)):
                    print(f"   - {r}")
    for f in falhas:
        print("falhou:", f)


if __name__ == "__main__":
    main()
