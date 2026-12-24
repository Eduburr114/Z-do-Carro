"""Solucionadores independentes.

O gerador obtém o gabarito por construção. Estas funções resolvem cada item de
novo, por outro caminho (força bruta ou enumeração de regras), a partir da
especificação e das alternativas. Um item só entra no banco se os dois
caminhos concordarem e se nenhuma outra alternativa puder ser defendida.
"""
from __future__ import annotations

from fractions import Fraction
from itertools import permutations, product

# --------------------------------------------------------------------------- lógica


def order_models(n: int, cons: list[list]) -> list[tuple[int, ...]]:
    """Posições possíveis (pos[pessoa]) que satisfazem todas as restrições."""
    return [p for p in permutations(range(n)) if all(order_holds(c, p) for c in cons)]


def order_holds(c: list, p: tuple[int, ...]) -> bool:
    k = c[0]
    if k == "before":
        return p[c[1]] < p[c[2]]
    if k == "next":
        return p[c[1]] + 1 == p[c[2]]
    if k == "at":
        return p[c[1]] == c[2]
    if k == "notat":
        return p[c[1]] != c[2]
    if k == "gap":
        return abs(p[c[1]] - p[c[2]]) == c[3] + 1
    if k == "notadj":
        return abs(p[c[1]] - p[c[2]]) != 1
    raise ValueError(k)


def syllogism_entails(ncat: int, premises: list[list], concl: list) -> bool:
    """Força bruta sobre diagramas de Venn: quais regiões são não vazias.

    Pressupõe, como dito no enunciado, que toda categoria tem ao menos um elemento.
    """
    regions = list(range(1, 2**ncat))
    has = lambda r, c: bool(r >> c & 1)  # noqa: E731
    dead = set()
    for q, a, b in premises:
        if q == "A":
            dead |= {r for r in regions if has(r, a) and not has(r, b)}
        elif q == "E":
            dead |= {r for r in regions if has(r, a) and has(r, b)}
    live = [r for r in regions if r not in dead]
    if len(live) > 18:
        raise ValueError("modelo grande demais para força bruta")
    needs = [{r for r in live if has(r, c)} for c in range(ncat)]
    for q, a, b in premises:
        if q == "I":
            needs.append({r for r in live if has(r, a) and has(r, b)})
        elif q == "O":
            needs.append({r for r in live if has(r, a) and not has(r, b)})
    q, a, b = concl
    found = False
    for mask in range(2 ** len(live)):
        m = {live[i] for i in range(len(live)) if mask >> i & 1}
        if any(not (m & need) for need in needs):
            continue
        found = True
        both = any(has(r, a) and has(r, b) for r in m)
        only = any(has(r, a) and not has(r, b) for r in m)
        if not {"A": not only, "E": not both, "I": both, "O": only}[q]:
            return False
    if not found:
        raise ValueError("premissas inconsistentes")
    return True


def cond_models(n: int, clauses: list[list]) -> list[tuple[bool, ...]]:
    """Cláusulas: ['if',[lits],lit], ['or',lit,lit], ['fact',lit], ['xor',lit,lit]; lit=[var,bool]."""
    out = []
    for m in product([False, True], repeat=n):
        ok = True
        for c in clauses:
            t = lambda l: m[l[0]] == l[1]  # noqa: E731,B023
            if c[0] == "if":
                ok = not all(t(x) for x in c[1]) or t(c[2])
            elif c[0] == "or":
                ok = t(c[1]) or t(c[2])
            elif c[0] == "xor":
                ok = t(c[1]) != t(c[2])
            elif c[0] == "fact":
                ok = t(c[1])
            if not ok:
                break
        if ok:
            out.append(m)
    return out


def knight_models(n: int, statements: list[list]) -> list[tuple[bool, ...]]:
    """statements[i] é a fala da pessoa i. Verdadeira se, e só se, i diz a verdade."""

    def val(s: list, m: tuple[bool, ...]) -> bool:
        k = s[0]
        if k == "is":
            return m[s[1]] == s[2]
        if k == "same":
            return m[s[1]] == m[s[2]]
        if k == "diff":
            return m[s[1]] != m[s[2]]
        if k == "count":
            return sum(m) == s[1]
        if k == "or":
            return m[s[1]] == s[2] or m[s[3]] == s[4]
        if k == "and":
            return m[s[1]] == s[2] and m[s[3]] == s[4]
        raise ValueError(k)

    return [m for m in product([False, True], repeat=n) if all(val(statements[i], m) == m[i] for i in range(n))]


# ------------------------------------------------------------------------- matrizes

MODS = {"rot": 8}
CATEGORICAL = {"shape"}


def matrix_predictions(rows: list[list], attr: str) -> set:
    """Valores previstos para a 9ª célula por toda regra compatível com as 8 visíveis.

    Considera regras por linha e por coluna.
    """

    def by_rows(g: list[list]) -> set:
        r1, r2, r3 = g[0], g[1], g[2][:2]
        pred: set = set()
        full = [r1, r2]
        if all(r[0] == r[1] == r[2] for r in full) and r3[0] == r3[1]:
            pred.add(r3[0])
        if attr == "marks":
            sets = [[frozenset(x) for x in r] for r in full]
            a, b = frozenset(r3[0]), frozenset(r3[1])
            for f in (
                lambda x, y: x ^ y, lambda x, y: x & y, lambda x, y: x | y, lambda x, y: x - y, lambda x, y: y - x,
            ):
                if all(f(r[0], r[1]) == r[2] for r in sets):
                    pred.add(tuple(sorted(f(a, b))))
            return pred
        if len(set(r1)) == 3 and set(r1) == set(r2) and r3[0] != r3[1] and set(r3) <= set(r1):
            pred |= set(r1) - set(r3)
        if attr in CATEGORICAL:
            return pred
        mod = MODS.get(attr)
        m = (lambda x: x % mod) if mod else (lambda x: x)
        steps = {m(r[1] - r[0]) for r in full} | {m(r[2] - r[1]) for r in full} | {m(r3[1] - r3[0])}
        if len(steps) == 1:
            pred.add(m(r3[1] + steps.pop()))
        if attr == "count":
            if all(r[0] + r[1] == r[2] for r in full):
                pred.add(r3[0] + r3[1])
            if all(r[0] - r[1] == r[2] for r in full):
                pred.add(r3[0] - r3[1])
        return pred

    norm = [[tuple(sorted(v)) if attr == "marks" and v is not None else v for v in r] for r in rows]
    cols = [[norm[r][c] if (r, c) != (2, 2) else None for r in range(3)] for c in range(3)]
    return by_rows(norm) | by_rows(cols)


def supported_options(preds: dict[str, set], options: list[dict]) -> list[int]:
    """Alternativas em que todo atributo tem ao menos uma regra que a sustente."""
    out = []
    for i, o in enumerate(options):
        if all((tuple(sorted(o[a])) if a == "marks" else o[a]) in p for a, p in preds.items()):
            out.append(i)
    return out


def series_predictions(seq: list[int], mod: int | None) -> set[int]:
    pred: set[int] = set()
    n = len(seq)
    for period in (1, 2, 3):
        if n > period + 1 and all(seq[i] == seq[i - period] for i in range(period, n)):
            pred.add(seq[n - period])
    if mod:
        st = [(seq[i + 1] - seq[i]) % mod for i in range(n - 1)]
        if len(set(st)) == 1:
            pred.add((seq[-1] + st[0]) % mod)
        if len(st) >= 4 and st[0] == st[2] and st[1] == st[3]:
            pred.add((seq[-1] + st[len(st) - 2]) % mod)
        acc = {(st[i + 1] - st[i]) % mod for i in range(len(st) - 1)}
        if len(acc) == 1:
            pred.add((seq[-1] + st[-1] + acc.pop()) % mod)
    return pred


# -------------------------------------------------------- transformações e operadores


def _g(n, v, f):
    return tuple(v[f(r, c)[0] * n + f(r, c)[1]] for r in range(n) for c in range(n))


GRID_OPS = {
    "rot90": lambda n, v: _g(n, v, lambda r, c: (n - 1 - c, r)),
    "rot180": lambda n, v: _g(n, v, lambda r, c: (n - 1 - r, n - 1 - c)),
    "rot270": lambda n, v: _g(n, v, lambda r, c: (c, n - 1 - r)),
    "flipH": lambda n, v: _g(n, v, lambda r, c: (r, n - 1 - c)),
    "flipV": lambda n, v: _g(n, v, lambda r, c: (n - 1 - r, c)),
    "transpose": lambda n, v: _g(n, v, lambda r, c: (c, r)),
    "swap": lambda n, v: tuple({0: 0, 1: 2, 2: 1}[x] for x in v),
    "down": lambda n, v: _g(n, v, lambda r, c: ((r - 1) % n, c)),
    "right": lambda n, v: _g(n, v, lambda r, c: (r, (c - 1) % n)),
}
SEQ_OPS = {
    "reverse": lambda s: s[::-1],
    "rotL": lambda s: s[1:] + s[:1],
    "rotR": lambda s: s[-1:] + s[:-1],
    "swapFirst": lambda s: s[1:2] + s[:1] + s[2:],
    "swapLast": lambda s: s[:-2] + s[-1:] + s[-2:-1],
    "swapEnds": lambda s: s[-1:] + s[1:-1] + s[:1],
    "dropFirst": lambda s: s[1:],
    "dropLast": lambda s: s[:-1],
    "dupFirst": lambda s: s[:1] + s,
    "dupLast": lambda s: s + s[-1:],
}


def compositions(ops: dict, depth: int):
    for d in range(1, depth + 1):
        yield from product(ops, repeat=d)


def grid_apply(names, n, v):
    for o in names:
        v = GRID_OPS[o](n, tuple(v))
    return tuple(v)


def seq_apply(names, s):
    s = tuple(s)
    for o in names:
        if len(s) < 2:
            return None
        s = SEQ_OPS[o](s)
    return s


def grid_outputs(n, pairs, c, depth=3) -> set:
    return {
        grid_apply(names, n, c)
        for names in compositions(GRID_OPS, depth)
        if all(grid_apply(names, n, a) == tuple(b) for a, b in pairs)
    }


def operator_outputs(examples: dict[str, list], query_in, query_ops, depth=2) -> set:
    """Todas as respostas possíveis, combinando toda interpretação compatível de cada operador."""
    cand = {
        op: [f for f in compositions(SEQ_OPS, depth) if all(seq_apply(f, a) == tuple(b) for a, b in ex)]
        for op, ex in examples.items()
    }
    outs = set()
    keys = list(cand)
    for combo in product(*(cand[k] for k in keys)):
        s = tuple(query_in)
        m = dict(zip(keys, combo))
        for op in query_ops:
            s = seq_apply(m[op], s) if s is not None else None
        outs.add(s)
    return outs


# ----------------------------------------------------------------------- sequências


def sequence_predictions(x: list[int]) -> set[int]:
    """Próximo termo segundo cada regra simples compatível com todos os termos dados.

    Uma regra só conta se tiver menos parâmetros que evidências (há pelo menos um
    termo sobrando que a confirma).
    """
    pred: set[Fraction] = set()
    f = [Fraction(v) for v in x]
    n = len(f)

    def poly(s, maxdeg):
        d, out = list(s), None
        last = [d[-1]]
        for deg in range(maxdeg + 1):
            if len(d) >= 2 and len(set(d)) == 1:
                out = sum(last)
                break
            d = [d[i + 1] - d[i] for i in range(len(d) - 1)]
            if not d:
                break
            last.append(d[-1])
        return out

    def affine(s):
        if len(s) < 4 or s[1] == s[0]:
            return None
        a = (s[2] - s[1]) / (s[1] - s[0])
        b = s[1] - a * s[0]
        return a * s[-1] + b if all(a * s[i] + b == s[i + 1] for i in range(len(s) - 1)) else None

    def geometric(s):
        if len(s) < 3 or 0 in s:
            return None
        r = s[1] / s[0]
        return s[-1] * r if all(s[i] * r == s[i + 1] for i in range(len(s) - 1)) else None

    def add(v):
        if v is not None:
            pred.add(v)

    add(poly(f, 3))
    add(affine(f))
    add(geometric(f))
    if n >= 5:
        for p, q, r in product(range(-3, 4), repeat=3):
            if q and all(p * f[i + 1] + q * f[i] + r == f[i + 2] for i in range(n - 2)):
                pred.add(p * f[-1] + q * f[-2] + r)
        for k, c in product(range(-1, 4), range(-3, 4)):
            if all(f[i] * (i + 1 + k) + c == f[i + 1] for i in range(n - 1)):
                pred.add(f[-1] * (n + k) + c)
    if n >= 6:
        nxt = f[n % 2 :: 2]
        oth = f[(n + 1) % 2 :: 2]
        for fn in (lambda s: poly(s, 1), geometric):
            for gn in (lambda s: poly(s, 1), geometric):
                v, w = fn(nxt), gn(oth)
                if v is not None and w is not None and len(nxt) >= 3 and len(oth) >= 3:
                    pred.add(v)
        for a, b in product(range(-3, 4), repeat=2):  # passos alternados: (×a, +b) e (+a, +b)
            for c, d in ((a, 0), (1, a)):
                even = lambda v: v * c + d  # noqa: E731,B023
                odd = lambda v: v + b  # noqa: E731,B023
                for fs in ((even, odd), (odd, even)):
                    if all(fs[i % 2](f[i]) == f[i + 1] for i in range(n - 1)):
                        pred.add(fs[(n - 1) % 2](f[-1]))
        inc = [f[i + 1] - f[i] for i in range(n - 1)]
        if all(inc[i] == inc[i - 2] for i in range(2, len(inc))):
            pred.add(f[-1] + inc[-2])
    return {int(v) if v.denominator == 1 else v for v in pred}


# ---------------------------------------------------------------------------- espaço

VIEW = (1.0, 0.85, 1.5)  # direção da câmera; a mesma de src/components/three
AXES = [((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((0, 1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0))]


def rotations() -> list:
    out = []
    for perm in permutations(range(3)):
        for signs in product((1, -1), repeat=3):
            m = [[0] * 3 for _ in range(3)]
            for i, p in enumerate(perm):
                m[i][p] = signs[i]
            det = (
                m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
                - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
                + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
            )
            if det == 1:
                out.append(m)
    return out


ROT = rotations()


def normalize(cubes) -> tuple:
    mn = [min(c[i] for c in cubes) for i in range(3)]
    return tuple(sorted(tuple(c[i] - mn[i] for i in range(3)) for c in cubes))


def rotate(cubes, m) -> tuple:
    return normalize([tuple(sum(m[i][j] * c[j] for j in range(3)) for i in range(3)) for c in cubes])


def canonical(cubes) -> tuple:
    return min(rotate(cubes, m) for m in ROT)


def visibility(cubes, k: int = 5) -> dict[tuple, float]:
    """Área visível de cada cubo (1 = as três faces voltadas à câmera inteiras), por traçado de raios."""
    occ = {tuple(c) for c in cubes}
    hi = max(max(c) for c in occ) + 2
    vis = {}
    for cube in occ:
        seen = 0
        for axis in range(3):
            for i, j in product(range(k), repeat=2):
                u, v = (i + 0.5) / k, (j + 0.5) / k
                p = [float(x) for x in cube]
                o = [a for a in range(3) if a != axis]
                p[axis] += 1.0 + 1e-6
                p[o[0]] += u
                p[o[1]] += v
                t, blocked = 0.0, False
                while all(q < hi for q in p):
                    if tuple(int(q // 1) for q in p) in occ:
                        blocked = True
                        break
                    dt = min(((q // 1) + 1 - q) / d for q, d in zip(p, VIEW)) + 1e-7
                    p = [q + d * dt for q, d in zip(p, VIEW)]
                    t += dt
                seen += not blocked
        vis[cube] = seen / (3 * k * k)
    return vis


def heightmap_cubes(h: list[list[int]]) -> list[tuple]:
    return [(x, y, z) for z, row in enumerate(h) for x, v in enumerate(row) for y in range(v)]


def stack_is_unambiguous(h: list[list[int]], min_vis=0.08) -> bool:
    """Nenhuma coluna poderia ter outra altura sem que a figura mudasse visivelmente."""
    base = visibility(heightmap_cubes(h))
    for z, row in enumerate(h):
        for x, v in enumerate(row):
            if v and base[(x, v - 1, z)] < min_vis:
                return False
            alt = [r[:] for r in h]
            alt[z][x] += 1
            if visibility(heightmap_cubes(alt))[(x, v, z)] < min_vis:
                return False
    return True


def project(cubes, view: str, n: int) -> tuple:
    """Matriz n×n por linhas (de cima para baixo) da vista pedida."""
    g = [0] * (n * n)
    for x, y, z in cubes:
        if view == "top":
            r, c = z, x
        elif view == "front":
            r, c = n - 1 - y, x
        else:  # direita: quem olha de +x vê a frente (+z) à esquerda
            r, c = n - 1 - y, n - 1 - z
        g[r * n + c] = 2
    return tuple(g)


def crop(n: int, v) -> tuple:
    on = [(i // n, i % n) for i, x in enumerate(v) if x]
    if not on:
        return ()
    r0, c0 = min(r for r, _ in on), min(c for _, c in on)
    return tuple(sorted((r - r0, c - c0) for r, c in on))


def reflect(p, line):
    """line = (a, b, c): a·x + b·y = c, com (a, b) unitário."""
    a, b, c = line
    d = a * p[0] + b * p[1] - c
    return (round(p[0] - 2 * a * d, 4), round(p[1] - 2 * b * d, 4))


def unfold(holes, folds) -> tuple:
    pts = {tuple(h) for h in holes}
    for line in reversed(folds):
        pts |= {reflect(p, line) for p in pts}
    return tuple(sorted(pts))


# --------------------------------------------------------------------------- memória


def run_updates(start: dict[str, int], steps: list[list]) -> dict[str, int]:
    m = dict(start)
    for var, op, arg in steps:
        v = m[arg] if isinstance(arg, str) else arg
        m[var] = m[var] + v if op == "+" else m[var] - v
    return m
