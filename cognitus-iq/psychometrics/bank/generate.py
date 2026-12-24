"""Gera o banco de 400 itens. Determinístico: mesma semente, mesmo arquivo.

    python -m bank.generate            # escreve ../data/item-bank.json
"""
from __future__ import annotations

import hashlib
import json
import math
import random
import sys
from collections import defaultdict
from pathlib import Path

from . import quant, verbal
from . import solvers as S

SEED = 20261224
OUT = Path(__file__).resolve().parents[2] / "data" / "item-bank.json"
DOMAINS = ["LOG", "ABS", "FLU", "VER", "QNT", "VIS", "MEM", "VEL"]
A_PRIOR = 1.2
MAX_TRIES = 20000

NAMES = ["Ana", "Beto", "Caio", "Dora", "Enzo", "Fábio", "Gil"]


def rng_for(*key) -> random.Random:
    return random.Random(f"{SEED}:{':'.join(map(str, key))}")


def item(domain, level, family, content, key, explanation, complexity, seconds, spec=None, options=0, limit=None, fmt=None):
    """`options` é o número de alternativas (0 = resposta construída → 2PL)."""
    return {
        "domain": domain, "level": level, "family": family,
        "format": fmt or ("choice" if options else "number"),
        "content": content, "key": key, "explanation": explanation,
        "complexity": complexity, "expectedSeconds": seconds, "deadlineSeconds": limit,
        "nOptions": options, "spec": spec or {},
    }


# =============================================================================== LOG


def ord_text(c) -> str:
    n = NAMES
    return {
        "before": lambda: f"{n[c[1]]} chegou antes de {n[c[2]]}.",
        "next": lambda: f"{n[c[1]]} chegou imediatamente antes de {n[c[2]]}.",
        "at": lambda: f"{n[c[1]]} chegou em {c[2] + 1}º lugar.",
        "notat": lambda: f"{n[c[1]]} não chegou em {c[2] + 1}º lugar.",
        "gap": lambda: f"Entre {n[c[1]]} e {n[c[2]]} "
        + ("chegou exatamente uma pessoa." if c[3] == 1 else f"chegaram exatamente {c[3]} pessoas."),
        "notadj": lambda: f"{n[c[1]]} e {n[c[2]]} não chegaram um logo após o outro.",
    }[c[0]]()


def ord_constraint(r, n, pos, kinds):
    while True:
        k = r.choice(kinds)
        a, b = r.sample(range(n), 2)
        if k in ("at", "notat"):
            c = [k, a, pos[a] if k == "at" else r.choice([p for p in range(n) if p != pos[a]])]
        elif k == "gap":
            g = abs(pos[a] - pos[b]) - 1
            if g < 1:
                continue
            c = [k, *sorted((a, b)), g]
        elif k == "notadj":
            c = [k, *sorted((a, b))]
        else:
            c = [k, a, b]
        if S.order_holds(c, pos):
            return c


def gen_order(level, idx):
    r = rng_for("order", level, idx)
    n = {1: 3, 2: 4, 3: 5, 4: 6, 5: 7}[level]
    kinds = {
        1: ["before", "next"], 2: ["before", "next", "notat"], 3: ["before", "next", "notat", "gap"],
        4: ["before", "notat", "gap", "notadj"], 5: ["before", "notat", "gap", "notadj"],
    }[level]
    max_cons = {1: 2, 2: 3, 3: 4, 4: 6, 5: 6}[level]
    names = ", ".join(NAMES[: n - 1]) + " e " + NAMES[n - 1]
    for _ in range(MAX_TRIES):
        pos = tuple(r.sample(range(n), n))
        if level < 5:
            cons, models = [], None
            while len(cons) < max_cons + 2:
                c = ord_constraint(r, n, pos, kinds)
                if c not in cons:
                    cons.append(c)
                models = S.order_models(n, cons)
                if len(models) == 1:
                    break
            if not models or len(models) != 1:
                continue
            for c in cons[:]:  # remove pistas redundantes
                rest = [x for x in cons if x is not c]
                if rest and len(S.order_models(n, rest)) == 1:
                    cons = rest
            if len(cons) > max_cons or len(cons) < min(level, 3) + (level >= 3) or (level == 1 and len(cons) < 2):
                continue
            if level >= 2 and len({c[0] for c in cons}) < 2:
                continue
            k = r.randrange(n)
            who = pos.index(k)
            opts = [NAMES[who]] + [NAMES[i] for i in range(n) if i != who]
            opts = opts[:5] if n > 5 else opts
            opts.append("Não é possível saber")
            stem = (f"{names} disputaram uma corrida, sem empates. " + " ".join(ord_text(c) for c in cons)
                    + f" Quem chegou em {k + 1}º lugar?")
            order = " → ".join(NAMES[pos.index(i)] for i in range(n))
            spec = {"kind": "order", "n": n, "cons": cons, "ask": ["position", k], "optSpec": [NAMES.index(o) if o in NAMES else None for o in opts]}
            return item("LOG", level, "ordenação", {"type": "text", "stem": stem, "options": opts}, 0,
                        f"A única ordem compatível é {order}.", n + len(cons) + 0.3 * sum(c[0] in ("notat", "gap", "notadj") for c in cons),
                        25 + 12 * level, spec, len(opts))
        cons = []
        while len(cons) < 5:
            c = ord_constraint(r, n, pos, kinds)
            if c not in cons:
                cons.append(c)
        models = S.order_models(n, cons)
        if not 4 <= len(models) <= 60:
            continue
        cand = [["before", a, b] for a in range(n) for b in range(n) if a != b] + [[k, a, p] for k in ("at", "notat") for a in range(n) for p in range(n)]
        cand = [c for c in cand if c not in cons]
        true = [c for c in cand if all(S.order_holds(c, m) for m in models)]
        # deduções que não seguem de uma pista isolada
        true = [c for c in true if not any(all(S.order_holds(c, m) for m in S.order_models(n, [x])) for x in cons)]
        maybe = [c for c in cand if 0.35 < sum(S.order_holds(c, m) for m in models) / len(models) < 0.95]
        if not true or len(maybe) < 4:
            continue
        key = r.choice(true)
        ds = r.sample(maybe, 4)
        opts = [ord_text(c) for c in [key, *ds]]
        stem = (f"{names} disputaram uma corrida, sem empates. " + " ".join(ord_text(c) for c in cons)
                + " Qual afirmação é necessariamente verdadeira?")
        return item("LOG", level, "ordenação", {"type": "text", "stem": stem, "options": opts}, 0,
                    f"Há {len(models)} ordens compatíveis com as pistas. Só esta afirmação vale em todas.",
                    n + len(cons) + len(models) / 20, 95,
                    {"kind": "order", "n": n, "cons": cons, "ask": ["must"], "optSpec": [key, *ds]}, 5)
    raise RuntimeError(f"order {level} {idx}")


CATS = ["dalvo", "rinco", "temo", "orbe", "luzo", "vesco", "gralo", "pilho", "marno", "zuco", "tivo", "belgo", "crino", "fuste", "nabo"]


def syl_text(q, a, b, names, end="."):
    x, y = names[a], names[b]
    return {"A": f"Todo {x} é {y}", "E": f"Nenhum {x} é {y}", "I": f"Algum {x} é {y}", "O": f"Algum {x} não é {y}"}[q] + end


def gen_syllogism(level, idx):
    r = rng_for("syl", level, idx)
    ncat = {1: 3, 2: 3, 3: 3, 4: 4, 5: 5}[level]
    names = r.sample([c for c in CATS if c != "nabo"], ncat)
    allowed = {1: ["AA"], 2: ["AE", "EA", "AI", "IA"], 3: ["EI", "IE", "AO", "OA", "EA", "AE"], 4: None, 5: None}[level]
    for _ in range(MAX_TRIES):
        chain = list(range(ncat))
        r.shuffle(chain)
        prem = []
        for i in range(ncat - 1):
            a, b = chain[i], chain[i + 1]
            if r.random() < 0.5 and level > 1:
                a, b = b, a
            prem.append([r.choice("AEIO" if level > 1 else "A"), a, b])
        qs = "".join(p[0] for p in prem)
        if allowed and qs not in allowed:
            continue
        if level >= 4 and (len(set(qs)) < 3 or sum(q in "IO" for q in qs) != 1):
            continue
        ends = (chain[0], chain[-1])
        try:
            good, bad = [], []
            for q in "AEIO":
                for a, b in (ends, ends[::-1]):
                    (good if S.syllogism_entails(ncat, prem, [q, a, b]) else bad).append([q, a, b])
        except ValueError:
            continue
        if level in (4, 5):  # premissas todas necessárias
            if not good or any(
                S_ok(ncat, [p for p in prem if p is not drop], good[0]) for drop in prem
            ):
                continue
        if len(good) not in (1, 2, 3) or len(bad) < 4:
            continue
        # a conclusão mais forte
        good.sort(key=lambda c: "AEOI".index(c[0]))
        key = good[0]
        ds = r.sample(bad, 4)
        opts = [syl_text(*c, names) for c in [key, *ds]]
        r.shuffle(prem)
        stem = (" ".join(syl_text(*p, names) for p in prem)
                + " Considere que existe ao menos um elemento de cada tipo. Qual conclusão é necessariamente verdadeira?")
        return item("LOG", level, "silogismo", {"type": "text", "stem": stem, "options": opts}, 0,
                    "É a única alternativa verdadeira em todas as situações que respeitam as premissas. As outras admitem contraexemplo.",
                    ncat * 2 + sum(q in "EO" for q in qs), 25 + 11 * level,
                    {"kind": "syllogism", "ncat": ncat, "premises": prem, "optSpec": [key, *ds]}, 5)
    raise RuntimeError(f"syl {level} {idx}")


def S_ok(ncat, prem, c):
    try:
        return S.syllogism_entails(ncat, prem, c)
    except ValueError:
        return False


LIGHTS = ["azul", "verde", "vermelha", "amarela", "branca", "roxa"]


def lit(x, cap=False):
    return f"{'A' if cap else 'a'} luz {LIGHTS[x[0]]} está {'acesa' if x[1] else 'apagada'}"


def clause_text(c):
    if c[0] == "if":
        return "Se " + " e ".join(lit(x) for x in c[1]) + ", então " + lit(c[2]) + "."
    if c[0] == "or":
        return lit(c[1], True) + " ou " + lit(c[2]) + ", ou ambas as coisas."
    if c[0] == "xor":
        return "Ou " + lit(c[1]) + ", ou " + lit(c[2]) + ", mas não as duas coisas."
    return lit(c[1], True) + "."


def gen_cond(level, idx):
    r = rng_for("cond", level, idx)
    n = {1: 3, 2: 4, 3: 4, 4: 5, 5: 6}[level]
    ncl = {1: 2, 2: 3, 3: 3, 4: 4, 5: 5}[level]
    for _ in range(MAX_TRIES):
        cl = []
        for _i in range(ncl):
            k = "if" if level <= 2 else r.choice(["if", "if", "or", "xor", "if2"])
            vs = r.sample(range(n), 3)
            ls = [[v, r.random() < (0.8 if level == 1 else 0.5)] for v in vs]
            cl.append(["if", ls[:2], ls[2]] if k == "if2" else ["if", [ls[0]], ls[1]] if k == "if" else [k, ls[0], ls[1]])
        fact = ["fact", [r.randrange(n), r.random() < 0.5]]
        cl.append(fact)
        used = {x[0] for c in cl for x in (c[1] if c[0] == "if" else [c[1]] + ([c[2]] if len(c) > 2 else []))}
        used |= {c[2][0] for c in cl if c[0] == "if"}
        if len(used) < n:
            continue
        m = S.cond_models(n, cl)
        if len(m) < 2:
            continue
        forced = [[v, m[0][v]] for v in range(n) if len({x[v] for x in m}) == 1 and v != fact[1][0]]
        free = [v for v in range(n) if len({x[v] for x in m}) == 2]
        if len(forced) != 1 or 2 * len(free) < 2:
            continue
        key = forced[0]
        if level == 1 and not any(c[0] == "if" and c[1] == [fact[1]] and c[2] == key for c in cl):
            continue
        if level >= 2:  # exige encadear: nenhuma cláusula isolada + fato resolve
            single = any(all(x[key[0]] == key[1] for x in S.cond_models(n, [c, fact])) for c in cl[:-1])
            if single:
                continue
        if level >= 3 and any(
            all(x[key[0]] == key[1] for x in S.cond_models(n, [c for c in cl if c is not d])) for d in cl[:-1]
        ) and level < 5:
            continue
        ds = [[key[0], not key[1]]] + [[v, b] for v in free for b in (True, False)]
        ds = ds[:1] + r.sample(ds[1:], min(3, len(ds) - 1))
        opts = [lit(x, True) + "." for x in [key, *ds]]
        stem = "Num painel, valem estas regras. " + " ".join(clause_text(c) for c in cl) + " Qual conclusão é necessariamente verdadeira?"
        return item("LOG", level, "condicionais", {"type": "text", "stem": stem, "options": opts}, 0,
                    f"As regras obrigam que {lit(key)}. As demais alternativas são falsas ou não podem ser garantidas.",
                    n + ncl, 25 + 11 * level, {"kind": "cond", "n": n, "clauses": cl, "optSpec": [key, *ds]}, len(opts))
    raise RuntimeError(f"cond {level} {idx}")


def knight_text(s):
    n = NAMES
    t = lambda i, v: f"{n[i]} {'diz a verdade' if v else 'mente'}"  # noqa: E731
    return {
        "is": lambda: t(s[1], s[2]),
        "same": lambda: f"{n[s[1]]} e {n[s[2]]} são do mesmo tipo",
        "diff": lambda: f"{n[s[1]]} e {n[s[2]]} são de tipos diferentes",
        "count": lambda: "nenhum de nós diz a verdade" if s[1] == 0 else f"exatamente {s[1]} de nós {'diz' if s[1] == 1 else 'dizem'} a verdade",
        "or": lambda: f"{t(s[1], s[2])} ou {t(s[3], s[4])}, ou ambas as coisas",
        "and": lambda: f"{t(s[1], s[2])} e {t(s[3], s[4])}",
    }[s[0]]()


def gen_knights(level, idx):
    r = rng_for("knight", level, idx)
    n = {3: 3, 4: 4, 5: 5}[level]
    for _ in range(MAX_TRIES):
        st = []
        for i in range(n):
            k = r.choice(["is", "same", "diff", "count"] + (["or", "and"] if level > 3 else []))
            others = [j for j in range(n) if j != i]
            a, b = r.sample(others, 2)
            st.append({"is": [k, a, r.random() < 0.4], "same": [k, a, b], "diff": [k, a, b], "count": [k, r.randint(1, n - 1)],
                       "or": [k, a, r.random() < 0.5, b, r.random() < 0.5], "and": [k, a, r.random() < 0.5, b, r.random() < 0.5]}[k])
        if len({s[0] for s in st}) < (2 if level == 3 else 3):
            continue
        m = S.knight_models(n, st)
        if len(m) != 1 or not 0 < sum(m[0]) < n:
            continue
        key = m[0]
        ds = set()
        while len(ds) < 4:
            d = list(key)
            for j in r.sample(range(n), r.choice([1, 1, 2])):
                d[j] = not d[j]
            if any(d) and tuple(d) != key:
                ds.add(tuple(d))
        ds = sorted(ds)

        def name(d):
            w = [NAMES[i] for i in range(n) if d[i]]
            return ("Só " + w[0]) if len(w) == 1 else ", ".join(w[:-1]) + " e " + w[-1]

        opts = [name(d) for d in [key, *ds]]
        stem = ("Numa ilha, cada habitante sempre diz a verdade ou sempre mente. "
                + " ".join(f"{NAMES[i]} afirma: “{knight_text(s)}”." for i, s in enumerate(st)) + " Quem diz a verdade?")
        return item("LOG", level, "verdade e mentira", {"type": "text", "stem": stem, "options": opts}, 0,
                    f"Testando todas as combinações, só uma não gera contradição: {opts[0]}.",
                    2 * n + sum(s[0] in ("or", "and") for s in st), 45 + 14 * level,
                    {"kind": "knights", "n": n, "statements": st, "optSpec": [list(key), *map(list, ds)]}, 5)
    raise RuntimeError(f"knights {level} {idx}")


def domain_log():
    out = []
    for lv in range(1, 6):
        out += [gen_order(lv, i) for i in range(4)] + [gen_syllogism(lv, i) for i in range(3)]
        out += [gen_cond(lv, i) for i in range(3 if lv <= 2 else 1)]
        out += [gen_knights(lv, i) for i in range(0 if lv <= 2 else 2)]
    return out


# ============================================================================ figuras

SHAPES = ["circle", "square", "triangle", "plus", "star", "pentagon"]
FILLS = ["none", "gray", "solid"]
PERIOD = {"circle": 1, "square": 90, "triangle": 120, "plus": 90, "star": 72, "pentagon": 72, "arrow": 360, "line": 180}


def prim(s, x, y, r, f="solid", rot=0):
    return {"s": s, "x": round(x, 2), "y": round(y, 2), "r": r, "f": f, "rot": round(rot % PERIOD[s], 2)}


def fig(prims, **kw):
    return {"k": "prims", "p": prims, **kw}


def grid(n, v):
    return {"k": "grid", "n": n, "v": list(v)}


def signature(f) -> str:
    """Assinatura visual: figuras com a mesma aparência têm a mesma assinatura."""
    if f["k"] == "grid":
        return f"g{f['n']}:{f['v']}"
    return "p:" + "|".join(sorted(json.dumps(p, sort_keys=True) for p in f["p"]))


MARK_POS = [(16, 6), (50, 6), (84, 6), (94, 50), (84, 94), (50, 94), (16, 94), (6, 50)]
COUNT_POS = {1: [(50, 50)], 2: [(34, 50), (66, 50)], 3: [(50, 34), (34, 64), (66, 64)], 4: [(34, 34), (66, 34), (34, 66), (66, 66)]}


def matrix_fig(c):
    sizes = {1: [12, 19, 27], 2: [8, 11, 14], 3: [7, 10, 13], 4: [7, 10, 13]}[c["count"]]
    p = [prim(c["shape"] if c["shape"] != "arrow" else "arrow", x, y, sizes[c["size"]], FILLS[c["fill"]], c["rot"] * 45)
         for x, y in COUNT_POS[c["count"]]]
    p += [prim("line", *MARK_POS[m], 7, "solid", 90 if m in (3, 7) else 0) for m in c["marks"]]
    return fig(p)


ATTRS = ["shape", "count", "size", "fill", "rot", "marks"]


def gen_matrix(level, idx):
    r = rng_for("matrix", level, idx)
    plans = {
        1: [{"count": "prog"}, {"size": "prog"}, {"fill": "prog"}, {"rot": "prog"}, {"shape": "rowconst"}, {"count": "prog"}],
        2: [{"count": "prog", "shape": "rowconst"}, {"size": "prog", "fill": "rowconst"}, {"rot": "prog", "fill": "rowconst"},
            {"shape": "dist3"}, {"fill": "prog", "shape": "rowconst"}, {"count": "prog", "fill": "rowconst"}],
        3: [{"shape": "dist3", "fill": "dist3"}, {"shape": "dist3", "count": "prog", "fill": "rowconst"}, {"rot": "prog", "fill": "dist3"},
            {"shape": "dist3", "size": "prog", "fill": "rowconst"}, {"count": "dist3", "fill": "dist3"}, {"shape": "dist3", "size": "dist3"}],
        4: [{"marks": "xor"}, {"marks": "or", "shape": "dist3"}, {"marks": "and", "fill": "dist3"}, {"count": "add", "shape": "dist3"},
            {"marks": "xor", "fill": "rowconst"}, {"shape": "dist3", "fill": "dist3", "size": "dist3"}],
        5: [{"marks": "xor", "shape": "dist3", "fill": "dist3"}, {"marks": "xor", "count": "add", "shape": "dist3"}, {"marks": "and", "rot": "prog", "fill": "dist3"},
            {"marks": "xor", "rot": "prog", "fill": "dist3"}, {"marks": "or", "shape": "dist3", "fill": "dist3", "size": "dist3"}, {"marks": "xor", "count": "sub", "shape": "dist3", "fill": "dist3"}],
    }
    plan = plans[level][idx]
    for _ in range(MAX_TRIES):
        base = {"shape": r.choice(SHAPES), "count": 1, "size": 2 if "count" not in plan else 1, "fill": 2, "rot": 0, "marks": ()}
        if "rot" in plan:
            base["shape"] = "arrow"
        cols = {}
        for a, rule in plan.items():
            if a == "marks":
                rows = []
                for _i in range(3):
                    x = tuple(sorted(r.sample(range(8), r.choice([3, 4, 5]))))
                    y = tuple(sorted(r.sample(range(8), r.choice([3, 4, 5]))))
                    f = {"xor": set.symmetric_difference, "or": set.union, "and": set.intersection}[rule]
                    rows.append([x, y, tuple(sorted(f(set(x), set(y))))])
                cols[a] = rows
                continue
            dom = {"shape": SHAPES, "count": [1, 2, 3, 4], "size": [0, 1, 2], "fill": [0, 1, 2], "rot": list(range(8))}[a]
            if rule == "rowconst":
                vs = r.sample(dom, 3)
                cols[a] = [[v] * 3 for v in vs]
            elif rule == "dist3":
                vs = r.sample(dom, 3)
                perms = [vs, vs[1:] + vs[:1], vs[2:] + vs[:2]] if r.random() < 0.5 else [vs, vs[2:] + vs[:2], vs[1:] + vs[:1]]
                cols[a] = perms
            elif rule == "prog":
                if a == "rot":
                    d = r.choice([1, 2, 3, 5, 7] if level > 1 else [1, 2])
                    cols[a] = [[(s + d * i) % 8 for i in range(3)] for s in r.sample(range(8), 3)]
                elif a == "count":
                    s = r.choice([1, 2])
                    cols[a] = [[s, s + 1, s + 2]] * 3
                else:
                    cols[a] = [[0, 1, 2]] * 3 if r.random() < 0.5 else [[2, 1, 0]] * 3
            else:  # add / sub
                rows = [(1, 1, 2), (1, 2, 3), (2, 1, 3), (1, 3, 4), (3, 1, 4), (2, 2, 4)]
                pick = r.sample(rows, 3)
                cols[a] = [list(t) if rule == "add" else [t[2], t[0], t[1]] for t in pick]
        if level == 1 and "shape" not in plan:  # forma muda por linha: contexto, não regra nova
            pass
        cells = [[{**base, **{a: cols[a][i][j] for a in plan}} for j in range(3)] for i in range(3)]
        if "marks" in plan and any(len(c["marks"]) == 0 for row in cells for c in row):
            continue
        preds = {a: S.matrix_predictions([[cells[i][j][a] if (i, j) != (2, 2) else None for j in range(3)] for i in range(3)], a) for a in ATTRS}
        key = cells[2][2]
        if any((key[a] if a != "marks" else tuple(sorted(key[a]))) not in preds[a] for a in ATTRS):
            continue
        # distratores: quase certos, nunca defensáveis
        opts, sigs = [key], {signature(matrix_fig(key))}
        tries = 0
        while len(opts) < 6 and tries < 400:
            tries += 1
            d = dict(key)
            pool = list(plan) if level > 1 else list(plan) + ["fill", "size"]
            for a in r.sample(pool, r.choice([1, 1, 2]) if len(pool) > 1 else 1):
                if a == "marks":
                    s = set(d[a])
                    s ^= set(r.sample(range(8), r.choice([1, 2])))
                    if not s:
                        continue
                    d[a] = tuple(sorted(s))
                else:
                    dom = {"shape": SHAPES, "count": [1, 2, 3, 4], "size": [0, 1, 2], "fill": [0, 1, 2], "rot": list(range(8))}[a]
                    seen = sorted({cells[i][j][a] for i in range(3) for j in range(3)}, key=str)
                    d[a] = r.choice(seen if len(seen) > 2 and r.random() < 0.7 else dom)
            g = signature(matrix_fig(d))
            if g in sigs or S.supported_options(preds, [d]):
                continue
            sigs.add(g)
            opts.append(d)
        if len(opts) < 6 or S.supported_options(preds, opts) != [0]:
            continue
        flat = [cells[i][j] for i in range(3) for j in range(3)][:8]
        rule_pt = {"prog": "progride a cada coluna", "rowconst": "é a mesma em cada linha", "dist3": "assume três valores, um por célula, em cada linha",
                   "xor": "na terceira coluna ficam as que aparecem em só uma das duas primeiras", "or": "a terceira coluna reúne as das duas primeiras",
                   "and": "na terceira coluna ficam só as comuns às duas primeiras", "add": "a terceira é a soma das duas primeiras", "sub": "a terceira é a primeira menos a segunda"}
        at_pt = {"shape": "Forma", "count": "Quantidade", "size": "Tamanho", "fill": "Preenchimento", "rot": "Direção", "marks": "Marcas da borda"}
        return item("ABS", level, "matriz", {"type": "matrix", "cells": [matrix_fig(c) for c in flat], "options": [matrix_fig(o) for o in opts]}, 0,
                    " ".join(f"{at_pt[a]}: {rule_pt[v]}." for a, v in plan.items()),
                    2 * len(plan) + sum(v in ("xor", "and", "or", "add", "sub") for v in plan.values()) * 1.5 + sum(v == "dist3" for v in plan.values()), 18 + 13 * level,
                    {"kind": "matrix", "cells": flat, "optSpec": opts}, 6)
    raise RuntimeError(f"matrix {level} {idx}")


RING = [(20, 20), (50, 20), (80, 20), (80, 50), (80, 80), (50, 80), (20, 80), (20, 50)]


def series_fig(f):
    p = [prim("square", x, y, 13, "none") for x, y in RING]
    p.append(prim("circle", *RING[f["t1"]], 8, "solid"))
    if f["t2"] is not None:
        p.append(prim("triangle", *RING[f["t2"]], 9, "gray"))
    if f["center"] is not None:
        c = f["center"]
        p.append(prim(["square", "circle", "star"][c // 3], 50, 50, 11, FILLS[c % 3]))
    return fig(p, frame=False)


def gen_series(level, idx):
    r = rng_for("series", level, idx)
    n = 5
    for _ in range(MAX_TRIES):
        def const(k):
            s = r.randrange(8)
            return [(s + k * i) % 8 for i in range(n + 1)]

        def alt(a, b):
            s, out = r.randrange(8), []
            for i in range(n + 1):
                out.append(s % 8)
                s += a if i % 2 == 0 else b
            return out

        def acc(d):
            s, out = r.randrange(8), []
            for i in range(n + 1):
                out.append(s % 8)
                s += d * (i + 1)
            return out

        sg = r.choice([1, -1])
        cyc = lambda vals: [vals[i % len(vals)] for i in range(n + 1)]  # noqa: E731
        t2 = center = None
        if level == 1:
            t1 = const(sg * [1, 1, 2, 2][idx])
        elif level == 2:
            t1, center = const(sg * [1, 2, 3, 1][idx]), cyc(r.sample(range(9), 2))
        elif level == 3:
            t1, t2 = const(sg * r.choice([1, 2, 3])), const(-sg * r.choice([1, 2, 3]))
        elif level == 4:
            t1, t2, center = const(sg * r.choice([1, 2, 3])), alt(*r.sample([1, 2, 3, -1, -2], 2)), cyc(r.sample(range(9), 3))
        else:
            t1, t2, center = acc(sg), alt(*r.sample([1, 2, 3, -1, -2, -3], 2)), cyc(r.sample(range(9), 3))
        if t2 and any(a == b for a, b in zip(t1, t2)):
            continue
        frames = [{"t1": t1[i], "t2": t2[i] if t2 else None, "center": center[i] if center else None} for i in range(n + 1)]
        preds = {"t1": S.series_predictions(t1[:n], 8), "t2": S.series_predictions(t2[:n], 8) if t2 else {None},
                 "center": S.series_predictions(center[:n], None) if center else {None}}
        key = frames[n]
        if any(key[a] not in preds[a] for a in preds) or any(len(preds[a]) != 1 for a in preds):
            continue
        act = [a for a in ("t1", "t2", "center") if key[a] is not None]
        opts, sigs = [key], {signature(series_fig(key))}
        for _t in range(500):
            if len(opts) == 6:
                break
            d = dict(key)
            for a in r.sample(act, r.choice([1, min(2, len(act))])):
                d[a] = r.choice(range(8)) if a != "center" else r.choice(sorted(set(center)) if r.random() < 0.7 else range(9))
            if d["t1"] == d["t2"] or signature(series_fig(d)) in sigs:
                continue
            sigs.add(signature(series_fig(d)))
            opts.append(d)
        if len(opts) < 6:
            continue
        desc = {1: "avança sempre o mesmo número de casas", 2: "avança um número fixo de casas e a figura central se alterna",
                3: "avança num sentido enquanto o triângulo avança no outro, cada um com passo fixo",
                4: "avança com passo fixo, o triângulo alterna dois passos e a figura central repete um ciclo de três",
                5: "avança uma casa a mais a cada quadro, o triângulo alterna dois passos e a figura central repete um ciclo de três"}[level]
        return item("ABS", level, "série de figuras",
                    {"type": "series", "cells": [series_fig(f) for f in frames[:n]], "options": [series_fig(o) for o in opts]}, 0,
                    f"O círculo {desc}.", len(act) + abs(((t1[1] - t1[0] + 4) % 8) - 4) * 0.3, 18 + 11 * level,
                    {"kind": "series", "cells": frames[:n], "optSpec": opts}, 6)
    raise RuntimeError(f"series {level} {idx}")


def domain_abs():
    return [x for lv in range(1, 6) for x in [gen_matrix(lv, i) for i in range(6)] + [gen_series(lv, i) for i in range(4)]]


# =============================================================================== FLU

OP_PT = {"rot90": "giro de 90° no sentido horário", "rot180": "giro de 180°", "rot270": "giro de 90° no sentido anti-horário", "flipH": "espelhamento horizontal",
         "flipV": "espelhamento vertical", "transpose": "reflexão na diagonal", "swap": "troca entre preto e cinza", "down": "deslocamento de uma linha para baixo",
         "right": "deslocamento de uma coluna para a direita", "reverse": "inverter a ordem", "rotL": "passar o primeiro para o fim", "rotR": "passar o último para o começo",
         "swapFirst": "trocar os dois primeiros", "swapLast": "trocar os dois últimos", "swapEnds": "trocar o primeiro com o último", "dropFirst": "retirar o primeiro",
         "dropLast": "retirar o último", "dupFirst": "repetir o primeiro", "dupLast": "repetir o último"}


def gen_analogy(level, idx):
    r = rng_for("analogy", level, idx)
    n = 3 if level <= 3 else 4
    npairs = 1 if level <= 3 else 2
    single = {1: ["rot90", "flipH", "flipV", "rot180", "swap"], 2: ["down", "right", "rot270", "transpose", "swap"]}
    for _ in range(MAX_TRIES):
        if level <= 2:
            ops = (single[level][idx],)
        else:
            ops = tuple(r.sample(list(S.GRID_OPS), 2 if level < 5 else 3))
        dens = 0.45 if n == 3 else 0.4
        rnd = lambda: tuple((r.choice([1, 2]) if r.random() < dens else 0) for _ in range(n * n))  # noqa: E731,B023
        pats = [rnd() for _ in range(npairs + 1)]
        if any(sum(x > 0 for x in p) < n or len(set(p)) < 3 for p in pats):
            continue
        pairs = [(p, S.grid_apply(ops, n, p)) for p in pats[:-1]]
        c = pats[-1]
        key = S.grid_apply(ops, n, c)
        if key == c or any(a == b for a, b in pairs):
            continue
        # composições que equivalem a uma mais curta não valem como difíceis
        if level >= 3:
            depth = len(ops)
            if any(S.grid_apply(q, n, c) == key and all(S.grid_apply(q, n, a) == b for a, b in pairs) for q in S.compositions(S.GRID_OPS, depth - 1)):
                continue
        if S.grid_outputs(n, pairs, c) != {key}:
            continue
        ds = []
        cand = [S.grid_apply(q, n, c) for q in S.compositions(S.GRID_OPS, 1 if level <= 2 else 2)] + [tuple(c)]
        r.shuffle(cand)
        for d in cand:
            if d != key and d not in ds:
                ds.append(d)
            if len(ds) == 5:
                break
        if len(ds) < 5:
            continue
        opts = [key, *ds]
        return item("FLU", level, "analogia por transformação",
                    {"type": "analogy", "pairs": [[grid(n, a), grid(n, b)] for a, b in pairs], "query": grid(n, c), "options": [grid(n, o) for o in opts]}, 0,
                    "Transformação: " + ", depois ".join(OP_PT[o] for o in ops) + ".", len(ops) * 2 + n + sum(o in ("down", "right", "transpose") for o in ops) * 0.5, 18 + 13 * level,
                    {"kind": "analogy", "n": n, "pairs": pairs, "query": c, "optSpec": opts}, 6)
    raise RuntimeError(f"analogy {level} {idx}")


GLYPHS = ["circle", "square", "triangle", "plus", "star", "pentagon"]
SYMS = ["⊕", "⊗", "⊖"]


def gen_operator(level, idx):
    r = rng_for("operator", level, idx)
    basic = ["reverse", "swapEnds", "dropFirst", "dupLast", "rotL"]
    subtle = ["rotR", "swapFirst", "swapLast", "dupFirst", "dropLast"]
    for _ in range(MAX_TRIES):
        ln = {1: 3, 2: 4, 3: 4, 4: 4, 5: 5}[level]
        if level == 1:
            ops = {"⊕": (basic[idx],)}
        elif level == 2:
            ops = {"⊕": (subtle[idx],)}
        elif level == 3:
            ops = {"⊕": tuple(r.sample(list(S.SEQ_OPS), 2))}
        elif level == 4:
            a, b = r.sample(list(S.SEQ_OPS), 2)
            ops = {"⊕": (a,), "⊗": (b,)}
        else:
            ops = {"⊕": tuple(r.sample(list(S.SEQ_OPS), 2)), "⊗": (r.choice(list(S.SEQ_OPS)),)}
        query_ops = {1: ["⊕"], 2: ["⊕"], 3: ["⊕"], 4: ["⊕", "⊗"], 5: r.choice([["⊕", "⊗", "⊕"], ["⊗", "⊕", "⊗"]])}[level]
        seq = lambda k: tuple(r.sample(range(6), k))  # noqa: E731,B023
        ex = {}
        for op, f in ops.items():
            ins = [seq(ln), seq(ln)]
            ex[op] = [(s, S.seq_apply(f, s)) for s in ins]
        if any(b is None or a == b for v in ex.values() for a, b in v):
            continue
        q = seq(ln)
        key = q
        for op in query_ops:
            key = S.seq_apply(ops[op], key) if key else None
        if not key or key == q or len(key) < 2 or len(key) > 7:
            continue
        if any(len(f) == 2 and any(S.seq_apply((o,), q) == S.seq_apply(f, q) for o in S.SEQ_OPS) for f in ops.values()):
            continue
        if S.operator_outputs(ex, q, query_ops) != {key}:
            continue
        ds = []
        cand = [S.seq_apply(f, q) for f in S.compositions(S.SEQ_OPS, 2)] + [S.seq_apply((o,), key) for o in S.SEQ_OPS]
        cand = [d for d in cand if d and d != key and abs(len(d) - len(key)) <= (0 if level < 4 else 1)]
        r.shuffle(cand)
        for d in cand:
            if d not in ds:
                ds.append(d)
            if len(ds) == 4:
                break
        if len(ds) < 4:
            continue
        opts = [key, *ds]
        g = lambda s: [GLYPHS[i] for i in s]  # noqa: E731
        return item("FLU", level, "indução de operador",
                    {"type": "operators", "examples": [{"op": op, "in": g(a), "out": g(b)} for op, v in ex.items() for a, b in v],
                     "query": {"in": g(q), "ops": query_ops}, "options": [g(o) for o in opts]}, 0,
                    " ".join(f"{op} significa: {', depois '.join(OP_PT[o] for o in f)}." for op, f in ops.items()),
                    sum(map(len, ops.values())) * 2 + len(query_ops) + ln * 0.5, 20 + 13 * level,
                    {"kind": "operators", "examples": {k: [list(map(list, p)) for p in v] for k, v in ex.items()}, "queryIn": q, "queryOps": query_ops, "optSpec": opts}, 5)
    raise RuntimeError(f"operator {level} {idx}")


def domain_flu():
    return [x for lv in range(1, 6) for x in [gen_analogy(lv, i) for i in range(5)] + [gen_operator(lv, i) for i in range(5)]]


# ========================================================================== VER, QNT


def domain_ver():
    out = []
    for lv, rows in verbal.ITEMS.items():
        for i, (fam, stem, opts, why) in enumerate(rows):
            out.append(item("VER", lv, fam, {"type": "text", "stem": stem, "options": opts}, 0, why, i, 14 + 3 * lv + (8 if fam == verbal.I else 0),
                            {"kind": "authored"}, len(opts)))
    return out


def domain_qnt():
    out = []
    for lv in range(1, 6):
        for i, (seq, ans, why) in enumerate(quant.SEQUENCES[lv]):
            out.append(item("QNT", lv, "sequência", {"type": "text", "stem": "Qual é o próximo número da sequência?", "sequence": seq, "options": None}, ans, why,
                            i * 1.5, 15 + 12 * lv, {"kind": "sequence", "terms": seq}))
        for i, (stem, ans, ds, why, _chk) in enumerate(quant.PROBLEMS[lv]):
            opts = [ans, *ds] if ds else None
            out.append(item("QNT", lv, "problema", {"type": "text", "stem": stem, "options": opts}, 0 if ds else ans, why, i, 22 + 15 * lv,
                            {"kind": "problem", "ref": [lv, i]}, len(opts) if opts else 0))
    return out


# =============================================================================== VIS


def random_polycube(r, n, box=3):
    cubes = {(0, 0, 0)}
    while len(cubes) < n:
        c = r.choice(sorted(cubes))
        a, d = r.randrange(3), r.choice([1, -1])
        q = list(c)
        q[a] += d
        t = cubes | {tuple(q)}
        if all(max(x[i] for x in t) - min(x[i] for x in t) < box for i in range(3)):
            cubes = t
    return S.normalize(cubes)


def connected(cubes):
    cubes = set(cubes)
    st, seen = [next(iter(cubes))], set()
    while st:
        c = st.pop()
        if c in seen:
            continue
        seen.add(c)
        for a in range(3):
            for d in (1, -1):
                q = list(c)
                q[a] += d
                if tuple(q) in cubes:
                    st.append(tuple(q))
    return seen == cubes


def well_seen(cubes, m=0.14):
    return min(S.visibility(cubes).values()) >= m


def gen_rotation(level, idx):
    r = rng_for("rotation", level, idx)
    n = {1: 4, 2: 5, 3: 5, 4: 6, 5: 7}[level]
    for _ in range(MAX_TRIES):
        p = random_polycube(r, n)
        if sum(max(c[i] for c in p) > 0 for i in range(3)) < (2 if level == 1 else 3):
            continue
        mirror = S.normalize([(-x, y, z) for x, y, z in p])
        chiral = S.canonical(mirror) != S.canonical(p)
        if level >= 3 and not chiral:
            continue
        if not well_seen(p):
            continue
        # distratores não congruentes ao alvo nem entre si
        canon = {S.canonical(p)}
        if chiral:
            canon.add(S.canonical(mirror))  # na dúvida, o espelho só entra por escolha explícita
        shapes = []
        if chiral and level >= 3:
            shapes.append(mirror)
        for _t in range(300):
            if len(shapes) >= 12:
                break
            src = list(mirror if level >= 4 and r.random() < 0.5 and chiral else p)
            rem = r.choice(src)
            rest = [c for c in src if c != rem]
            if not connected(rest):
                continue
            c = r.choice(rest)
            q = list(c)
            q[r.randrange(3)] += r.choice([1, -1])
            if tuple(q) in rest or tuple(q) == rem:
                continue
            d = S.normalize(rest + [tuple(q)])
            if max(max(c) for c in d) > 3 or S.canonical(d) in canon:
                continue
            canon.add(S.canonical(d))
            shapes.append(d)

        def oriented(s, avoid):
            ms = S.ROT[:]
            r.shuffle(ms)
            for m in ms:
                o = S.rotate(s, m)
                if o != avoid and well_seen(o):
                    return o
            return None

        if level == 1:
            turns = [S.rotate(p, m) for m in S.ROT if m[1][1] == 1]
            turns = [t for t in turns if t != p and well_seen(t)]
            key = r.choice(turns) if turns else None
        else:
            key = oriented(p, p)
        ds = []
        for s in shapes:
            o = oriented(s, p)
            if o:
                ds.append(o)
            if len(ds) == 4:
                break
        if not key or len(ds) < 4 or (level >= 3 and S.canonical(ds[0]) != S.canonical(mirror)):
            continue
        opts = [key, *ds]
        return item("VIS", level, "rotação 3D", {"type": "rotation", "target": p, "options": opts}, 0,
                    "É a única peça que coincide com o modelo depois de girada" + (". Uma das outras é o seu reflexo no espelho, que nenhum giro transforma no modelo." if level >= 3 else "."),
                    n + (2 if level >= 3 else 0) + len({c[1] for c in p}) * 0.3, 20 + 9 * level, {"kind": "rotation"}, 5)
    raise RuntimeError(f"rotation {level} {idx}")


def gen_projection(level, idx):
    r = rng_for("projection", level, idx)
    n = {1: 4, 2: 5, 3: 7, 4: 8, 5: 10}[level]
    view = (["top", "front", "right", "top", "front"][level - 1], ["front", "right", "top", "right", "right"][level - 1])[idx]
    label = {"top": "de cima, com a frente voltada para baixo", "front": "de frente", "right": "do lado direito"}[view]
    for _ in range(MAX_TRIES):
        p = random_polycube(r, n)
        if min(max(c[i] for c in p) for i in range(3)) < 1 or not well_seen(p, 0.1):
            continue
        b = 3
        key = S.project(p, view, b)
        cand = [S.project(p, v, b) for v in ("top", "front", "right") if v != view]
        flip = S.grid_apply(("flipH",), b, key)
        cand += [flip, S.grid_apply(("flipV",), b, key), S.grid_apply(("rot90",), b, key)]
        for _i in range(12):
            t = list(key)
            j = r.randrange(b * b)
            t[j] = 2 - t[j]
            if sum(t):
                cand.append(tuple(t))
        ds, seen = [], {S.crop(b, key)}
        for d in cand:
            if S.crop(b, d) not in seen:
                seen.add(S.crop(b, d))
                ds.append(d)
            if len(ds) == 4:
                break
        if len(ds) < 4 or sum(key) < 6:
            continue
        opts = [key, *ds]
        return item("VIS", level, "projeção", {"type": "projection", "target": p, "view": view, "stem": f"Como esta peça é vista {label}?", "options": [grid(b, o) for o in opts]}, 0,
                    "É o contorno formado pelos cubos quando se olha a peça na direção pedida.", n * 0.8 + 3, 20 + 8 * level,
                    {"kind": "projection", "n": b, "optSpec": opts}, 5)
    raise RuntimeError(f"projection {level} {idx}")


Q2 = math.sqrt(0.5)
SQUARE = [(0.0, 0.0), (100.0, 0.0), (100.0, 100.0), (0.0, 100.0)]


def poly_axes(poly):
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    mx, my = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    lines = [(1, 0, mx), (0, 1, my), (Q2, -Q2, Q2 * (mx - my)), (Q2, Q2, Q2 * (mx + my))]
    verts = {(round(x, 3), round(y, 3)) for x, y in poly}
    return [ln for ln in lines if {tuple(round(v, 3) for v in S.reflect(p, ln)) for p in poly} == verts]


def clip(poly, line, side):
    a, b, c = line
    f = lambda p: side * (a * p[0] + b * p[1] - c)  # noqa: E731
    out = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        if f(p) >= -1e-9:
            out.append(p)
        if (f(p) > 1e-9) != (f(q) > 1e-9) and abs(f(p)) > 1e-9 and abs(f(q)) > 1e-9:
            t = f(p) / (f(p) - f(q))
            out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
    return out


def paper(poly, holes=(), crease=None):
    p = [{"s": "poly", "pts": [[round(x, 2), round(y, 2)] for x, y in poly], "f": "paper"}]
    if crease:
        p.append({"s": "crease", "pts": crease, "f": "none"})
    p += [prim("circle", x, y, 4, "solid") for x, y in holes]
    return fig(p, sheet=True)


def crease_segment(poly, line):
    a, b, c = line
    pts = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        fp, fq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if abs(fp) < 1e-6:
            pts.append(p)
        elif fp * fq < 0 and abs(fq) > 1e-6:
            t = fp / (fp - fq)
            pts.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
    return [[round(x, 2), round(y, 2)] for x, y in pts[:2]]


def gen_folding(level, idx):
    r = rng_for("folding", level, idx)
    nf, nh = {1: (1, 1), 2: (2, 1), 3: (2, 2), 4: (3, 1), 5: (3, 2)}[level]
    for _ in range(MAX_TRIES):
        poly, folds, steps, diag = SQUARE[:], [], [], 0
        for _f in range(nf):
            axes = poly_axes(poly)
            if level <= 2:
                axes = [a for a in axes if a[0] in (0, 1)]
            ln = r.choice(axes)
            diag += ln[0] not in (0, 1)
            steps.append(paper(poly, crease=crease_segment(poly, ln)))
            poly = clip(poly, ln, r.choice([1, -1]))
            folds.append(ln)
        if (level >= 4 and not diag) or (level == 5 and diag == 3):
            continue
        cent = [(6.25 + 12.5 * i, 6.25 + 12.5 * j) for i in range(8) for j in range(8)]

        def inside(p, m=7.5):
            for i, a in enumerate(poly):
                b = poly[(i + 1) % len(poly)]
                L = math.dist(a, b)
                if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L < m - 1.3:
                    return False
            return True

        spots = [p for p in cent if inside(p)]
        if len(spots) < nh:
            continue
        holes = r.sample(spots, nh)
        if nh == 2 and math.dist(*holes) < 12:
            continue
        key = S.unfold(holes, folds)
        if len(key) != nh * 2**nf or min(math.dist(a, b) for i, a in enumerate(key) for b in key[:i]) < 10:
            continue
        cand = []
        if nf > 1:
            for k in range(nf):
                cand.append(S.unfold(holes, folds[:k] + folds[k + 1 :]))
        alt_axes = [(1, 0, 50), (0, 1, 50), (Q2, -Q2, 0), (Q2, Q2, Q2 * 100)]
        for k in range(nf):
            for a in alt_axes:
                cand.append(S.unfold(holes, folds[:k] + [a] + folds[k + 1 :]))
        for p in key:
            nb = [q for q in cent if 0 < math.dist(p, q) < 13]
            cand.append(tuple(sorted([q for q in key if q != p] + [r.choice(nb)])))
        r.shuffle(cand)
        ds = []
        for d in cand:
            d = tuple(sorted(d))
            if d != key and d not in ds and all(0 < v < 100 for p in d for v in p) and len(d) > 0 and all(math.dist(a, b) >= 9 for i, a in enumerate(d) for b in d[:i]):
                ds.append(d)
            if len(ds) == 4:
                break
        if len(ds) < 4:
            continue
        opts = [key, *ds]
        steps.append(paper(poly, holes))
        return item("VIS", level, "dobra de papel", {"type": "folding", "steps": steps, "options": [paper(SQUARE, o) for o in opts]}, 0,
                    f"Cada dobra duplica os furos por reflexão na linha da dobra: {nh}·2^{nf} = {len(key)} furos.", nf * 2 + nh + diag, 20 + 9 * level,
                    {"kind": "folding", "holes": holes, "folds": folds, "optSpec": opts}, 5)
    raise RuntimeError(f"folding {level} {idx}")


def gen_count(level, idx):
    r = rng_for("count", level, idx)
    w, d, hm, lo, hi = {1: (2, 2, 2, 4, 6), 2: (3, 2, 3, 7, 10), 3: (3, 3, 3, 11, 15), 4: (4, 3, 4, 17, 23), 5: (4, 4, 4, 25, 34)}[level]
    for _ in range(MAX_TRIES):
        h = [[r.randint(0 if r.random() < 0.3 else 1, hm) for _ in range(w)] for _ in range(d)]
        # colunas mais altas ao fundo ajudam a manter tudo visível
        if r.random() < 0.9:
            for x in range(w):
                col = sorted((h[z][x] for z in range(d)), reverse=True)
                for z in range(d):
                    h[z][x] = col[z]
        tot = sum(map(sum, h))
        if not lo <= tot <= hi or min(map(max, h)) == 0 or max(map(max, h)) < min(hm, 2):
            continue
        cubes = S.heightmap_cubes(h)
        if not connected(cubes) or not S.stack_is_unambiguous(h):
            continue
        hidden = sum(v == 0 for v in S.visibility(cubes).values())
        if hidden < (level - 1):
            continue
        return item("VIS", level, "contagem de cubos",
                    {"type": "stack", "target": cubes, "stem": "Quantos cubos formam a pilha? Não há buracos escondidos: todo cubo está apoiado no chão ou em outro cubo."}, tot,
                    f"Somando as colunas: {' + '.join(str(v) for row in h for v in row if v)} = {tot}.", tot * 0.3 + hidden, 12 + 8 * level,
                    {"kind": "stack", "heights": h})
    raise RuntimeError(f"count {level} {idx}")


def domain_vis():
    return [x for lv in range(1, 6) for x in [gen_rotation(lv, i) for i in range(4)] + [g(lv, i) for g in (gen_projection, gen_folding, gen_count) for i in range(2)]]


# =============================================================================== MEM


def digits(r, n):
    while True:
        d = [r.randint(1, 9)]
        while len(d) < n:
            x = r.randint(1, 9)
            if x != d[-1] and (len(d) < 2 or x != d[-2]) and abs(x - d[-1]) != 1:
                d.append(x)
        if n > 9 or len(set(d)) >= min(n, 7) - 1:
            return d


def domain_mem():
    out = []
    for lv in range(1, 6):
        for fam, mode, lens in (("dígitos, ordem direta", "forward", [(4, 5), (5, 6), (7, 7), (8, 8), (9, 10)]),
                                ("dígitos, ordem inversa", "backward", [(3, 3), (4, 5), (5, 6), (7, 7), (8, 9)]),
                                ("dígitos, em ordem crescente", "sorted", [(3, 4), (4, 5), (6, 6), (7, 7), (8, 8)])):
            for i in range(2 if mode != "sorted" else 1):
                r = rng_for("digits", mode, lv, i)
                n = lens[lv - 1][i]
                d = digits(r, n) if mode != "sorted" else r.sample(range(1, 10), n)
                while mode == "sorted" and d == sorted(d):
                    r.shuffle(d)
                key = {"forward": d, "backward": d[::-1], "sorted": sorted(d)}[mode]
                out.append(item("MEM", lv, fam, {"type": "digits", "sequence": d, "mode": mode, "itemMs": 1000}, "".join(map(str, key)),
                                f"A sequência era {' '.join(map(str, d))}.", n + (0 if mode == "forward" else 1.2), 6 + 2.4 * n, {"kind": "digits", "mode": mode}, fmt="digits"))
        for fam, mode, lens in (("blocos, ordem direta", "forward", [(3, 4), (5, 5), (6, 6), (7, 7), (8, 9)]),
                                ("blocos, ordem inversa", "backward", [(3, 3), (4, 4), (5, 5), (6, 6), (7, 8)])):
            for i in range(2 if mode == "forward" else 1):
                r = rng_for("cells", mode, lv, i)
                n = lens[lv - 1][i]
                while True:
                    seq = r.sample(range(16), n)
                    if all(max(abs(a // 4 - b // 4), abs(a % 4 - b % 4)) > 0 for a, b in zip(seq, seq[1:])) and sum(abs(a - b) == 1 for a, b in zip(seq, seq[1:])) <= 1:
                        break
                out.append(item("MEM", lv, fam, {"type": "cells", "grid": 4, "sequence": seq, "mode": mode, "itemMs": 800}, seq if mode == "forward" else seq[::-1],
                                "A resposta é a sequência de casas na ordem pedida.", n + (0 if mode == "forward" else 1), 6 + 2.2 * n, {"kind": "cells", "mode": mode}, fmt="cells"))
        for i in range(2):
            r = rng_for("update", lv, i)
            nv, ns = {1: (1, 3), 2: (2, 3), 3: (2, 5), 4: (3, 6), 5: (3, 8)}[lv]
            ns += i
            vs = ["A", "B", "C"][:nv]
            while True:
                start = {v: r.randint(2, 9) for v in vs}
                steps, m, ok = [], dict(start), True
                for k in range(ns):
                    v = vs[k % nv] if k < nv else r.choice(vs)
                    if lv >= 4 and r.random() < 0.3:
                        arg = r.choice([x for x in vs if x != v])
                    else:
                        arg = r.randint(1, 5)
                    op = r.choice("+-")
                    new = S.run_updates(m, [[v, op, arg]])
                    if not 0 <= new[v] <= 20:
                        ok = False
                        break
                    m = new
                    steps.append([v, op, arg])
                if ok:
                    ask = r.choice(vs)
                    if sum(s[0] == ask for s in steps) >= max(1, ns // (nv + 1)) and (nv == 1 or steps[-1][0] != ask):
                        break
            frames = [f"{v} = {x}" for v, x in start.items()] + [f"{v} {'+' if o == '+' else '−'} {a}" for v, o, a in steps]
            out.append(item("MEM", lv, "atualização", {"type": "updating", "frames": frames, "ask": ask, "itemMs": 1900}, m[ask],
                            f"Ao final, {', '.join(f'{k} = {x}' for k, x in m.items())}.", ns + nv * 2, 5 + 2.1 * len(frames) + 4,
                            {"kind": "updating", "start": start, "steps": steps, "ask": ask}))
    return out


# =============================================================================== VEL


def token(r, shapes, fills=(0, 2)):
    s = r.choice(shapes)
    return (s, FILLS[r.choice(fills)], r.choice([0, 90, 180, 270]) if s == "arrow" else 0)


def tokfig(t):
    return fig([prim(t[0], 50, 50, 34, t[1], t[2])])


def domain_vel():
    out = []
    for lv in range(1, 6):
        row = {1: 4, 2: 5, 3: 6, 4: 8, 5: 10}[lv]
        easy = lv <= 2
        for i in range(3):  # busca de símbolos
            r = rng_for("search", lv, i)
            present = [True, False, r.random() < 0.5][i]
            shapes = SHAPES if easy else ["arrow", "triangle", "square"] if lv > 3 else ["arrow", "star", "pentagon"]
            allt = sorted({token(r, shapes, (0, 1, 2) if lv > 2 else (0, 2)) for _ in range(400)})
            tg = r.sample(allt, 2)
            rest = [t for t in allt if t not in tg]
            near = [t for t in rest if t[0] in (tg[0][0], tg[1][0])] or rest
            rw = [r.choice(near if not easy else rest) for _ in range(row)]
            if present:
                rw[r.randrange(row)] = r.choice(tg)
            out.append(item("VEL", lv, "busca de símbolos", {"type": "search", "targets": [tokfig(t) for t in tg], "row": [tokfig(t) for t in rw], "options": ["Sim", "Não"]},
                            0 if present else 1, "Um dos símbolos procurados aparece na fileira." if present else "Nenhum dos símbolos procurados aparece na fileira.",
                            row + i * 0.1, 3, {"kind": "search"}, 2, limit={1: 6, 2: 5.5, 3: 5, 4: 5, 5: 5}[lv]))
        for i in range(3):  # código
            r = rng_for("code", lv, i)
            k = {1: 4, 2: 5, 3: 6, 4: 7, 5: 9}[lv]
            shapes = SHAPES if easy else ["arrow", "triangle", "square", "star"] if lv > 3 else ["arrow", *SHAPES[:4]]
            allt = sorted({token(r, shapes, (0, 1, 2) if lv > 2 else (0, 2)) for _ in range(400)})
            tb = r.sample(allt, k)
            p = r.randrange(k)
            opts = [str(j + 1) for j in range(k)]
            out.append(item("VEL", lv, "código", {"type": "code", "table": [{"d": j + 1, "g": tokfig(t)} for j, t in enumerate(tb)], "probe": tokfig(tb[p]), "options": opts},
                            p, f"O símbolo corresponde ao número {p + 1} na tabela.", k + i * 0.1, 3, {"kind": "code"}, k, limit={1: 6, 2: 5.5, 3: 5, 4: 4.5, 5: 4.5}[lv]))
        for i in range(2):  # comparação
            r = rng_for("compare", lv, i)
            ln = {1: 4, 2: 5, 3: 7, 4: 8, 5: 10}[lv]
            al = "ACEFHJKLMNPRTUVXY3479"
            a = "".join(r.choice(al) for _ in range(ln))
            b = a
            if i == 1:
                j = r.randrange(1, ln - 1)
                b = a[:j] + a[j + 1] + a[j] + a[j + 2 :] if lv > 3 and a[j] != a[j + 1] else a[:j] + r.choice([c for c in al if c != a[j]]) + a[j + 1 :]
            out.append(item("VEL", lv, "comparação", {"type": "compare", "left": a, "right": b, "options": ["Iguais", "Diferentes"]}, 0 if a == b else 1,
                            "As sequências são idênticas." if a == b else "As sequências diferem.", ln, 3, {"kind": "compare"}, 2, limit={1: 5, 2: 5, 3: 5, 4: 5, 5: 5}[lv]))
        for i in range(2):  # contagem
            r = rng_for("tally", lv, i)
            tot = {1: 6, 2: 8, 3: 10, 4: 13, 5: 16}[lv] + i
            shapes = SHAPES if easy else ["arrow", "triangle", "square"]
            allt = sorted({token(r, shapes, (0, 2)) for _ in range(300)})
            tg = r.choice(allt)
            c = r.randint(2, 3 + lv // 2)
            near = [t for t in allt if t != tg and (easy or t[0] == tg[0] or t[1] == tg[1])]
            rw = [tg] * c + [r.choice(near) for _ in range(tot - c)]
            r.shuffle(rw)
            lo = max(1, c - r.randint(0, 3))
            opts = [str(lo + j) for j in range(5)]
            if str(c) not in opts:
                opts = [str(c - 2 + j) for j in range(5)]
            out.append(item("VEL", lv, "contagem", {"type": "tally", "target": tokfig(tg), "row": [tokfig(t) for t in rw], "options": opts}, opts.index(str(c)),
                            f"O símbolo aparece {c} vezes.", tot, 4, {"kind": "tally"}, 5, limit={1: 6, 2: 6, 3: 6, 4: 6.5, 5: 7}[lv]))
    return out


# ============================================================================ montagem

FIXED_ORDER = {"search", "code", "compare", "tally"}  # ordem das alternativas faz parte da tarefa
LAST = "Não é possível saber"


def finalize(items):
    by = defaultdict(list)
    for it in items:
        by[(it["domain"], it["level"])].append(it)
    pos_pool: dict[int, list[int]] = defaultdict(list)
    r = rng_for("posições")
    out = []
    for d in DOMAINS:
        for lv in range(1, 6):
            group = sorted(by[(d, lv)], key=lambda x: x["complexity"])  # estável
            assert len(group) == 10, (d, lv, len(group))
            for i, it in enumerate(group):
                it["id"] = f"{d}-{lv}-{i + 1:02d}"
                n = it.pop("nOptions")
                it["model"] = "3PL" if n else "2PL"
                b = -3 + lv + round(-0.4 + 0.8 * i / 9, 3)
                it["params"] = {"a": A_PRIOR, "b": round(b, 3), "c": round(1 / n, 4) if n else 0.0, "status": "provisional"}
                if n and it["content"]["type"] not in FIXED_ORDER:
                    opts = it["content"]["options"]
                    spec = it["spec"].get("optSpec")
                    tail = opts[-1] == LAST
                    m = n - tail
                    if not pos_pool[m]:
                        pos_pool[m] = r.sample(range(m), m)
                    target = pos_pool[m].pop()
                    rest = list(range(1, m))
                    r.shuffle(rest)
                    order = rest[:target] + [0] + rest[target:] + ([n - 1] if tail else [])
                    it["content"]["options"] = [opts[j] for j in order]
                    if spec:
                        it["spec"]["optSpec"] = [spec[j] for j in order]
                    it["key"] = target
                it["expectedSeconds"] = round(it["expectedSeconds"], 1)
                it.pop("complexity")
                keys = ["id", "domain", "level", "family", "model", "format", "content", "key", "explanation", "params", "expectedSeconds", "deadlineSeconds", "spec"]
                out.append({k: it[k] for k in keys})
    return out


def build():
    items = []
    for f in (domain_log, domain_abs, domain_flu, domain_ver, domain_qnt, domain_vis, domain_mem, domain_vel):
        items += f()
        print(f"  {f.__name__}: {len(items)}", file=sys.stderr)
    items = finalize(items)
    body = json.dumps(items, ensure_ascii=False, separators=(",", ":"))
    return {"version": hashlib.sha256(body.encode()).hexdigest()[:12], "seed": SEED, "items": json.loads(body)}


def dump(bank) -> str:
    head = f'{{"version":"{bank["version"]}","seed":{bank["seed"]},"items":[\n'
    return head + ",\n".join(json.dumps(i, ensure_ascii=False, separators=(",", ":")) for i in bank["items"]) + "\n]}\n"


if __name__ == "__main__":
    OUT.parent.mkdir(exist_ok=True)
    b = build()
    OUT.write_text(dump(b), encoding="utf-8")
    print(f"{len(b['items'])} itens, versão {b['version']} → {OUT}")
