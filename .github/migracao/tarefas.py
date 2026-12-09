"""Lê do pg_restore (stdin) as linhas de cron.job e vault.secrets e mostra
só nome, horário e o alvo de cada tarefa. Nunca imprime chaves."""
import re
import sys

tabela, colunas = None, []
for linha in sys.stdin:
    linha = linha.rstrip("\n")
    m = re.match(r"^COPY (\S+) \((.*)\) FROM stdin;$", linha)
    if m:
        tabela, colunas = m.group(1), [c.strip() for c in m.group(2).split(",")]
        continue
    if linha == "\\.":
        tabela = None
        continue
    if not tabela:
        continue
    v = dict(zip(colunas, linha.split("\t")))
    if tabela == "cron.job":
        cmd = v.get("command", "").replace("\\n", " ")
        alvos = re.findall(r"/functions/v1/[\w-]+|/rest/v1/rpc/[\w-]+", cmd)
        sqls = re.findall(r"(?:select|perform)\s+([\w.]+)\s*\(", cmd, re.I)
        print(f"tarefa: {v.get('jobname')} | horario: {v.get('schedule')} | ativa: {v.get('active')} | chama: {', '.join(alvos + sqls) or '?'}")
    elif tabela == "vault.secrets":
        print(f"chave guardada (vault): {v.get('name')}")
