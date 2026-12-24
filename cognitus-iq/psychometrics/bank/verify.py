"""Verifica o banco final (o arquivo JSON que o aplicativo usa) e escreve um relatório.

    python -m bank.verify              # sai com código 1 se houver erro

Lê apenas o arquivo pronto. Nos itens de texto gerado, reinterpreta o enunciado em
português para conferir que ele diz o mesmo que a especificação resolvida.
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter, defaultdict
from fractions import Fraction
from pathlib import Path

from . import quant
from . import solvers as S
from .generate import DOMAINS, LIGHTS, NAMES, OUT, signature

REPORT = Path(__file__).resolve().parents[2] / "docs" / "VERIFICACAO-DO-BANCO.md"
AUTHORED = "revisão humana pendente"


def visual(o) -> str:
    if isinstance(o, dict):
        return signature(o)
    return json.dumps(o, ensure_ascii=False)


def text_key(o) -> str:
    return re.sub(r"\W+", " ", str(o).lower()).strip()


# ------------------------------------------------------------ releitura dos enunciados
N = "|".join(NAMES)
C_RE = [
    (rf"({N}) chegou imediatamente antes de ({N})", lambda m: ["next", NAMES.index(m[1]), NAMES.index(m[2])]),
    (rf"({N}) chegou antes de ({N})", lambda m: ["before", NAMES.index(m[1]), NAMES.index(m[2])]),
    (rf"({N}) chegou em (\d)º lugar", lambda m: ["at", NAMES.index(m[1]), int(m[2]) - 1]),
    (rf"({N}) não chegou em (\d)º lugar", lambda m: ["notat", NAMES.index(m[1]), int(m[2]) - 1]),
    (rf"Entre ({N}) e ({N}) chegou exatamente uma pessoa", lambda m: ["gap", NAMES.index(m[1]), NAMES.index(m[2]), 1]),
    (rf"Entre ({N}) e ({N}) chegaram exatamente (\d) pessoas", lambda m: ["gap", NAMES.index(m[1]), NAMES.index(m[2]), int(m[3])]),
    (rf"({N}) e ({N}) não chegaram um logo após o outro", lambda m: ["notadj", NAMES.index(m[1]), NAMES.index(m[2])]),
]


def parse_with(rules, s):
    for rx, f in rules:
        m = re.fullmatch(rx + r"\.?", s.strip())
        if m:
            return f(m)
    raise ValueError(f"frase não reconhecida: {s!r}")


def lits(s):
    m = re.fullmatch(r"[aA] luz (\w+) está (acesa|apagada)", s.strip().rstrip("."))
    return [LIGHTS.index(m[1]), m[2] == "acesa"]


def parse_clause(s):
    s = s.strip().rstrip(".")
    if s.startswith("Se "):
        a, b = s[3:].split(", então ")
        return ["if", [lits(x) for x in a.split(" e ")], lits(b)]
    if s.endswith(", ou ambas as coisas"):
        a, b = s.removesuffix(", ou ambas as coisas").split(" ou ")
        return ["or", lits(a), lits(b)]
    if s.startswith("Ou "):
        a, b = s[3:].removesuffix(", mas não as duas coisas").split(", ou ")
        return ["xor", lits(a), lits(b)]
    return ["fact", lits(s)]


T = rf"({N}) (diz a verdade|mente)"
K_RE = [
    (rf"{T} ou {T}, ou ambas as coisas", lambda m: ["or", NAMES.index(m[1]), m[2] != "mente", NAMES.index(m[3]), m[4] != "mente"]),
    (rf"{T} e {T}", lambda m: ["and", NAMES.index(m[1]), m[2] != "mente", NAMES.index(m[3]), m[4] != "mente"]),
    (T, lambda m: ["is", NAMES.index(m[1]), m[2] != "mente"]),
    (rf"({N}) e ({N}) são do mesmo tipo", lambda m: ["same", NAMES.index(m[1]), NAMES.index(m[2])]),
    (rf"({N}) e ({N}) são de tipos diferentes", lambda m: ["diff", NAMES.index(m[1]), NAMES.index(m[2])]),
    (r"exatamente (\d) de nós (?:diz|dizem) a verdade", lambda m: ["count", int(m[1])]),
]


# ------------------------------------------------------------------ um método por família


def defensible(it) -> tuple[list[int] | None, str]:
    """Índices das alternativas defensáveis e o método usado; None = sem solução mecânica."""
    c, s, opts = it["content"], it["spec"], it["content"].get("options")
    k = s["kind"]
    if k == "order":
        sent = [x for x in re.split(r"(?<=\.)\s+", c["stem"])]
        head, body, ask = sent[0], sent[1:-1], sent[-1]
        n = s["n"]
        assert all(x in head for x in NAMES[:n]) and all(x not in head for x in NAMES[n:])
        # a última frase do corpo pode conter o ponto de abreviação; não há nenhuma neste banco
        cons = [parse_with(C_RE, x) for x in body]
        models = S.order_models(n, cons)
        if ask.startswith("Quem chegou"):
            pos = int(re.search(r"(\d)º", ask)[1]) - 1
            who = {m.index(pos) for m in models}
            return ([opts.index(NAMES[w]) for w in who] if len(who) == 1 else [opts.index("Não é possível saber")]), "força bruta sobre permutações"
        return [i for i, o in enumerate(opts) if all(S.order_holds(parse_with(C_RE, o), m) for m in models)], "força bruta sobre permutações"
    if k == "syllogism":
        words: list[str] = []

        def p(x):
            m = re.fullmatch(r"(Todo|Nenhum|Algum) (\w+)( não)? é (\w+)\.", x)
            for w in (m[2], m[4]):
                if w not in words:
                    words.append(w)
            q = {"Todo": "A", "Nenhum": "E", "Algum": "O" if m[3] else "I"}[m[1]]
            return [q, words.index(m[2]), words.index(m[4])]

        prem = [p(x) for x in re.split(r"(?<=\.)\s+", c["stem"].split(" Considere")[0])]
        n = len(words)
        cc = [p(o) for o in opts]
        assert len(words) == n == s["ncat"]
        return [i for i, x in enumerate(cc) if S.syllogism_entails(n, prem, x)], "força bruta sobre diagramas de Venn"
    if k == "cond":
        body = c["stem"].split("regras. ")[1].split(" Qual conclusão")[0]
        cl = [parse_clause(x) for x in re.split(r"(?<=\.)\s+", body)]
        m = S.cond_models(s["n"], cl)
        return [i for i, o in enumerate(opts) if all(x[lits(o)[0]] == lits(o)[1] for x in m)], "tabela-verdade completa"
    if k == "knights":
        st = [parse_with(K_RE, x) for x in re.findall(r"“(.+?)”", c["stem"])]
        m = S.knight_models(s["n"], st)
        sets = [frozenset(NAMES.index(x) for x in re.findall(N, o)) for o in opts]
        good = {frozenset(i for i, v in enumerate(x) if v) for x in m}
        return ([i for i, x in enumerate(sets) if x in good] if len(good) == 1 else []), "tabela-verdade completa"
    if k == "matrix":
        g = s["cells"] + [None]
        rows = [g[i : i + 3] for i in (0, 3, 6)]
        preds = {a: S.matrix_predictions([[x[a] if x else None for x in r] for r in rows], a) for a in g[0]}
        return S.supported_options(preds, s["optSpec"]), "enumeração de regras por linha e coluna"
    if k == "series":
        ok = []
        fr = s["cells"]
        pr = {}
        for a, mod in (("t1", 8), ("t2", 8), ("center", None)):
            seq = [f[a] for f in fr]
            pr[a] = {None} if seq[0] is None else S.series_predictions(seq, mod)
        for i, o in enumerate(s["optSpec"]):
            if all(o[a] in pr[a] for a in pr):
                ok.append(i)
        return ok, "enumeração de regras de passo e ciclo"
    if k == "analogy":
        out = S.grid_outputs(s["n"], [(tuple(a), tuple(b)) for a, b in s["pairs"]], tuple(s["query"]))
        return [i for i, o in enumerate(opts) if tuple(o["v"]) in out], "enumeração de 819 composições de transformações"
    if k == "operators":
        ex = {op: [(tuple(a), tuple(b)) for a, b in v] for op, v in s["examples"].items()}
        out = S.operator_outputs(ex, s["queryIn"], s["queryOps"])
        return [i for i, o in enumerate(s["optSpec"]) if tuple(o) in out], "enumeração de 110 interpretações por operador"
    if k == "rotation":
        t = S.canonical(c["target"])
        return [i for i, o in enumerate(opts) if S.canonical(o) == t], "comparação nas 24 rotações do cubo"
    if k == "projection":
        want = S.crop(s["n"], S.project(c["target"], c["view"], s["n"]))
        return [i for i, o in enumerate(opts) if S.crop(o["n"], o["v"]) == want], "projeção ortogonal"
    if k == "folding":
        # caminho inverso: cada ponto da folha é dobrado e vê-se se cai num furo
        cent = [(6.25 + 12.5 * i, 6.25 + 12.5 * j) for i in range(8) for j in range(8)]
        hs = [tuple(h) for h in s["holes"]]
        side = {}
        for ln in range(len(s["folds"])):
            a, b, cc = s["folds"][ln]
            side[ln] = a * hs[0][0] + b * hs[0][1] - cc > 0

        def fold(p):
            for i, ln in enumerate(s["folds"]):
                v = ln[0] * p[0] + ln[1] * p[1] - ln[2]
                if (v > 0) != side[i] and abs(v) > 1e-6:
                    p = S.reflect(p, ln)
            return p

        want = {p for p in cent if any(abs(fold(p)[0] - h[0]) + abs(fold(p)[1] - h[1]) < 0.01 for h in hs)}
        r = lambda q: {(round(x, 2), round(y, 2)) for x, y in q}  # noqa: E731
        return [i for i, o in enumerate(opts) if r((p["x"], p["y"]) for p in o["p"] if p["s"] == "circle") == r(want)], "dobra direta de 64 pontos"
    if k == "search":
        t = {signature(x) for x in c["targets"]}
        return [0 if any(signature(x) in t for x in c["row"]) else 1], "comparação direta"
    if k == "code":
        return [i for i, x in enumerate(c["table"]) if signature(x["g"]) == signature(c["probe"])], "comparação direta"
    if k == "compare":
        return [0 if c["left"] == c["right"] else 1], "comparação direta"
    if k == "tally":
        n = sum(signature(x) == signature(c["target"]) for x in c["row"])
        return [i for i, o in enumerate(opts) if o == str(n)], "contagem direta"
    if k == "problem" and opts:
        ans = str(quant.PROBLEMS[s["ref"][0]][s["ref"][1]][4]())
        return [i for i, o in enumerate(opts) if o == ans], "cálculo por segundo método"
    if k == "authored":
        return None, AUTHORED
    raise ValueError(k)


def constructed(it) -> tuple[set, str]:
    c, s = it["content"], it["spec"]
    k = s["kind"]
    if k == "sequence":
        return S.sequence_predictions(c["sequence"]), "enumeração de regras de recorrência"
    if k == "problem":
        v = Fraction(quant.PROBLEMS[s["ref"][0]][s["ref"][1]][4]())
        return {int(v)} if v.denominator == 1 else {v}, "cálculo por segundo método"
    if k == "stack":
        return {len({tuple(x) for x in c["target"]})}, "contagem direta e teste de visibilidade"
    if k == "digits":
        d = c["sequence"]
        return {"".join(map(str, {"forward": d, "backward": d[::-1], "sorted": sorted(d)}[c["mode"]]))}, "reaplicação da regra"
    if k == "cells":
        d = c["sequence"]
        return {tuple(d if c["mode"] == "forward" else d[::-1])}, "reaplicação da regra"
    if k == "updating":
        m: dict[str, int] = {}
        for f in c["frames"]:
            a, op, b = f.split()
            v = m[b] if b.isalpha() else int(b)
            m[a] = v if op == "=" else m[a] + v if op == "+" else m[a] - v
        return {m[c["ask"]]}, "execução dos quadros exibidos"
    raise ValueError(k)


def verify(bank) -> tuple[list[str], dict]:
    errs: list[str] = []
    items = bank["items"]
    methods: dict = defaultdict(Counter)
    keypos: dict = defaultdict(Counter)
    seen: dict[str, str] = {}
    if len(items) != 400 or len({i["id"] for i in items}) != 400:
        errs.append("o banco deve ter 400 itens com identificadores únicos")
    cnt = Counter((i["domain"], i["level"]) for i in items)
    errs += [f"{d} nível {lv}: {cnt[(d, lv)]} itens" for d in DOMAINS for lv in range(1, 6) if cnt[(d, lv)] != 10]
    for it in items:
        e = lambda m: errs.append(f"{it['id']}: {m}")  # noqa: E731,B023
        c, p = it["content"], it["params"]
        opts = c.get("options")
        body = json.dumps({k: v for k, v in c.items() if k != "options"}, sort_keys=True) + json.dumps(sorted(map(visual, opts)) if opts else "")
        if body in seen:
            e(f"conteúdo repetido de {seen[body]}")
        seen[body] = it["id"]
        if not it["explanation"].strip():
            e("sem explicação")
        if not (0.2 <= p["a"] <= 3 and -3 <= p["b"] <= 3 and 0 <= p["c"] <= 0.5) or p["status"] != "provisional":
            e("parâmetros fora do previsto")
        if abs(p["b"] - (it["level"] - 3)) > 0.41:
            e("dificuldade incompatível com o nível")
        if (it["model"] == "3PL") != bool(opts) or (p["c"] > 0) != bool(opts):
            e("modelo incompatível com o formato de resposta")
        if (it["domain"] == "VEL") != (it["deadlineSeconds"] is not None):
            e("prazo só pode existir em velocidade de processamento")
        try:
            if opts:
                if len({visual(o) for o in opts}) != len(opts) or (isinstance(opts[0], str) and len({text_key(o) for o in opts}) != len(opts)):
                    e("alternativas repetidas")
                if not 0 <= it["key"] < len(opts):
                    e("gabarito fora do intervalo")
                if it["domain"] != "VEL":
                    keypos[len(opts)][it["key"]] += 1
                got, how = defensible(it)
                if got is not None and got != [it["key"]]:
                    e(f"gabarito {it['key']}, mas o solucionador encontrou {got}")
            else:
                got, how = constructed(it)
                k = tuple(it["key"]) if isinstance(it["key"], list) else it["key"]
                if got != {k}:
                    e(f"gabarito {k}, mas o solucionador encontrou {got}")
            if it["spec"]["kind"] == "stack" and not S.stack_is_unambiguous(it["spec"]["heights"]):
                e("pilha com cubo impossível de inferir")
            for sh in ([c["target"]] if c["type"] in ("rotation", "projection") else []) + (opts if c["type"] == "rotation" else []):
                if min(S.visibility(sh).values()) < 0.09:
                    e("cubo quase totalmente escondido")
            methods[(it["domain"], it["family"])][how] += 1
        except Exception as x:  # noqa: BLE001
            e(f"falha na verificação: {x!r}")
    return errs, {"methods": methods, "keypos": keypos}


def report(bank, errs, info) -> str:
    n_auth = sum(m[AUTHORED] for m in info["methods"].values())
    lines = ["# Verificação do banco de itens", "", "Gerado por `python -m bank.verify`. Não edite à mão.", "",
             f"- Versão do banco: `{bank['version']}`", f"- Itens: {len(bank['items'])}", f"- Erros: {len(errs)}",
             f"- Com gabarito confirmado por solucionador: {len(bank['items']) - n_auth}", f"- Sem verificação mecânica possível: {n_auth} (compreensão verbal)", "",
             "Os itens verbais passaram só por checagens de estrutura. Antes de qualquer uso com consequência, precisam de revisão por especialistas em língua "
             "portuguesa e de um painel de sensibilidade cultural e regional.", "",
             "| Domínio | Família | Itens | Como o gabarito foi conferido |", "|---|---|---|---|"]
    for (d, f), m in sorted(info["methods"].items(), key=lambda x: (DOMAINS.index(x[0][0]), x[0][1])):
        lines.append(f"| {d} | {f} | {sum(m.values())} | {', '.join(m)} |")
    lines += ["", "## Posição da resposta correta", "", "Exceto velocidade, em que a ordem das alternativas faz parte da tarefa.", "", "| Alternativas | A | B | C | D | E | F |", "|---|---|---|---|---|---|---|"]
    for n, k in sorted(info["keypos"].items()):
        lines.append(f"| {n} | " + " | ".join(str(k[i]) if i < n else "" for i in range(6)) + " |")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    bank = json.loads(OUT.read_text(encoding="utf-8"))
    errs, info = verify(bank)
    REPORT.write_text(report(bank, errs, info), encoding="utf-8")
    for x in errs:
        print("ERRO", x)
    print(f"{len(bank['items'])} itens, {len(errs)} erros")
    sys.exit(bool(errs))
