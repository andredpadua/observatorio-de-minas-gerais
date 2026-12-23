"""Diz se alguma lista de manchetes mudou: sai com 0 se está tudo igual, com 1 se mudou.

Compara só as notícias, não a hora da coleta. Uso: python mudou.py <pasta antes> <pasta agora>
"""
import glob
import json
import os
import sys


def itens(caminho):
    try:
        with open(caminho, encoding="utf-8") as f:
            return json.load(f).get("itens")
    except (OSError, ValueError):
        return None


antes, agora = sys.argv[1:3]
mudou = [n for n in map(os.path.basename, glob.glob(os.path.join(agora, "*.json")))
         if itens(os.path.join(agora, n)) != itens(os.path.join(antes, n))]
print("mudaram:", ", ".join(sorted(mudou)) or "nenhuma")
sys.exit(1 if mudou else 0)
