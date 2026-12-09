"""Escolhe, da lista do pg_restore, o que vai para o banco novo.

Entra: tudo de public e drizzle (estrutura, dados, permissões, regras),
extensões, gatilhos em auth, contas (auth.users e auth.identities),
buckets e regras do storage, tabelas do realtime, histórico de migrações.
Fica de fora: o resto de auth/storage/realtime/vault/cron, que o Supabase
novo já tem ou que só valia no projeto antigo.
"""
import re
import sys

DADOS_EXTRA = {
    ("auth", "users"), ("auth", "identities"),
    ("storage", "buckets"),
    ("supabase_migrations", "schema_migrations"),
}
TIPOS_FIXOS = (
    "TABLE DATA", "SEQUENCE SET", "SEQUENCE OWNED BY", "FK CONSTRAINT",
    "DEFAULT ACL", "ROW SECURITY", "PUBLICATION TABLE", "INDEX ATTACH",
    "TABLE ATTACH", "EVENT TRIGGER", "MATERIALIZED VIEW DATA", "TYPE",
)
entrou, saiu = [], []
for linha in open(sys.argv[1], encoding="utf-8"):
    if linha.startswith(";") or not linha.strip():
        continue
    m = re.match(r"^(\d+); (\d+) (\d+) (.*)$", linha.rstrip("\n"))
    resto = m.group(4)
    tipo = next((t for t in TIPOS_FIXOS if resto.startswith(t + " ")), resto.split(" ")[0])
    partes = resto[len(tipo) + 1:].split(" ")
    esquema = partes[0]
    nome = partes[1] if len(partes) > 1 else ""
    if tipo == "ACL" or tipo == "COMMENT":
        alvo = partes[1] if len(partes) > 1 else ""
        esquema = partes[0]
        ok = esquema in ("public", "drizzle")
    elif tipo == "EXTENSION":
        ok = True
    elif tipo == "SCHEMA":
        ok = nome == "drizzle"
    elif tipo == "EVENT TRIGGER":
        ok = False
    elif tipo == "TABLE DATA":
        ok = esquema in ("public", "drizzle") or (esquema, nome) in DADOS_EXTRA
    elif tipo == "PUBLICATION TABLE":
        ok = esquema == "public"
    elif tipo == "TRIGGER" and esquema == "auth":
        ok = True
    elif tipo == "POLICY" and esquema == "storage":
        ok = True
    else:
        ok = esquema in ("public", "drizzle")
    (entrou if ok else saiu).append(linha)
    if ok:
        sys.stdout.write(linha)

with open("/tmp/resumo-selecao.txt", "w") as f:
    f.write(f"Itens escolhidos: {len(entrou)}; deixados de fora: {len(saiu)}\n")
    f.write("Escolhidos fora de public/drizzle:\n")
    for l in entrou:
        if " public " not in l and " drizzle " not in l:
            f.write("  " + l.split(" ", 3)[3])
