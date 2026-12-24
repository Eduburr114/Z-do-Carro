"""Escreve a migração que carrega os itens no banco de dados (sem conteúdo nem gabarito, que ficam no servidor)."""
import hashlib
import json

from .generate import OUT

SQL = OUT.parents[1] / "supabase" / "migrations" / "20261224000400_items.sql"


def build() -> str:
    bank = json.loads(OUT.read_text(encoding="utf-8"))
    q = lambda s: "'" + str(s).replace("'", "''") + "'"  # noqa: E731
    h = lambda i: hashlib.sha256(json.dumps([i["content"], i["key"]], ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()  # noqa: E731
    a = [f"({q(i['id'])},{q(i['domain'])},{i['level']},{q(i['family'])},{q(i['model'])},{q(h(i))},{q(bank['version'])})" for i in bank["items"]]
    p = [f"({q(i['id'])},{i['params']['a']},{i['params']['b']},{i['params']['c']},'provisional')" for i in bank["items"]]
    return ("-- Gerado por psychometrics/bank/seed_sql.py. Não edite à mão.\n"
            "insert into public.items (id, domain, level, family, model, content_sha256, bank_version) values\n" + ",\n".join(a) + ";\n"
            "insert into public.item_parameters (item_id, a, b, c, status) values\n" + ",\n".join(p) + ";\n")


if __name__ == "__main__":
    SQL.write_text(build(), encoding="utf-8")
