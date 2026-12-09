"""Lê do pg_restore (stdin) as linhas de cron.job e vault.secrets.

Sem argumentos: mostra só nome, horário e o alvo de cada tarefa (nunca chaves).
Com --sql: escreve os comandos cron.schedule para recriar as tarefas ativas.
"""
import re
import sys

GERAR_SQL = len(sys.argv) > 1 and sys.argv[1] == "--sql"


def literal(s):
    return "'" + s.replace("'", "''") + "'"


def desescapa(s):
    # Formato texto do COPY: \n, \t, \\ ...
    return re.sub(r"\\(.)", lambda m: {"n": "\n", "t": "\t", "r": "\r"}.get(m.group(1), m.group(1)), s)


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
    v = dict(zip(colunas, [desescapa(x) for x in linha.split("\t")]))
    if tabela == "cron.job":
        cmd = v.get("command", "")
        if GERAR_SQL:
            if v.get("active") == "t":
                print(f"select cron.schedule({literal(v['jobname'])}, {literal(v['schedule'])}, {literal(cmd)});")
            continue
        alvos = re.findall(r"/functions/v1/[\w-]+|/rest/v1/rpc/[\w-]+", cmd)
        sqls = re.findall(r"(?:select|perform)\s+([\w.]+)\s*\(", cmd, re.I)
        print(f"tarefa: {v.get('jobname')} | horario: {v.get('schedule')} | ativa: {v.get('active')} | chama: {', '.join(alvos + sqls) or '?'}")
    elif tabela == "vault.secrets" and not GERAR_SQL:
        print(f"chave guardada (vault): {v.get('name')}")
