"""Da exportação ao arquivo de calibração.

    python -m cognitus_psych --responses respostas.csv [--external externos.csv] --out calibracao.json --report relatorio.md

Entrada: CSV exportados pela área de pesquisa (ver docs/VALIDACAO.md).
Saída: JSON para importar como rascunho e um relatório legível.
"""
from __future__ import annotations

import argparse
import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from . import stats as st
from .calibrate import fit, judge
from .irt import eap

BANK = Path(__file__).resolve().parents[2] / "data" / "item-bank.json"
DOMAINS = ["LOG", "ABS", "FLU", "VER", "QNT", "VIS", "MEM", "VEL"]
BANDS = [(18, 24), (25, 34), (35, 44), (45, 54), (55, 64), (65, 74), (75, 120)]
# (variável, grupo focal, rótulo): cada contraste compara o focal com todos os demais
MIN_DIF = 100


def first_sessions(df: pd.DataFrame) -> pd.DataFrame:
    """Só a primeira sessão de cada pessoa, para não calibrar com efeito de prática."""
    order = df.drop_duplicates("session_id").sort_values("session_order").drop_duplicates("research_id")
    return df[df.session_id.isin(order.session_id)]


def run(df: pd.DataFrame, bank: dict, external: pd.DataFrame | None = None, source: str = "dados reais") -> dict:
    items = {i["id"]: i for i in bank["items"]}
    df = df[df.valid.astype(bool) & ~df.extended_time.astype(bool) & df.item_id.isin(items)].copy()
    base = first_sessions(df)
    out: dict = {"bankVersion": bank["version"], "date": date.today().isoformat(), "source": source,
                 "participants": int(base.research_id.nunique()), "responses": int(len(base)), "items": [], "dif": [], "reliability": {}, "norms": [], "convergent": []}
    params = {i: {"a": v["params"]["a"], "b": v["params"]["b"], "c": v["params"]["c"], "status": "provisional"} for i, v in items.items()}
    for d in DOMAINS:
        sub = base[base.domain == d]
        if sub.empty:
            continue
        m = sub.pivot_table(index="session_id", columns="item_id", values="correct", aggfunc="first")
        ids = list(m.columns)
        cal = fit(m.to_numpy(float), np.array([items[i]["params"]["c"] for i in ids]))
        for j, i in enumerate(ids):
            status, flags = judge(cal, j, items[i]["model"])
            rec = {"itemId": i, "status": status, "n": int(cal.n[j]), "a": round(float(cal.a[j]), 4), "b": round(float(cal.b[j]), 4), "c": round(float(cal.c[j]), 4),
                   "seA": round(float(cal.se_a[j]), 4), "seB": round(float(cal.se_b[j]), 4), "seC": None if np.isnan(cal.se_c[j]) else round(float(cal.se_c[j]), 4),
                   "rmsd": round(float(cal.rmsd[j]), 4), "flags": flags}
            out["items"].append(rec)
            if status == "calibrated":
                params[i] = {**{k: rec[k] for k in "abc"}, "status": "calibrated"}

    # θ com os parâmetros vigentes após esta calibração
    rows = []
    for (sid, d), g in df.groupby(["session_id", "domain"]):
        p = [params[i] for i in g.item_id]
        m, se, _, _ = eap(g.correct, [q["a"] for q in p], [q["b"] for q in p], [q["c"] for q in p])
        rows.append({"session_id": sid, "domain": d, "theta": m, "se": se, "cal": all(q["status"] == "calibrated" for q in p)})
    th = pd.DataFrame(rows)
    meta = df.drop_duplicates("session_id").set_index("session_id")
    wide = th.pivot(index="session_id", columns="domain", values="theta")
    wide_se = th.pivot(index="session_id", columns="domain", values="se")
    full = wide.dropna().index if set(DOMAINS) <= set(wide.columns) else wide.index[:0]
    glob = wide.loc[full, DOMAINS].mean(axis=1) if len(full) else pd.Series(dtype=float)
    glob_se = np.sqrt((wide_se.loc[full, DOMAINS] ** 2).sum(axis=1)) / len(DOMAINS) if len(full) else pd.Series(dtype=float)
    allcal = th.groupby("session_id").cal.all()
    firsts = set(base.session_id)

    for d in DOMAINS:
        t = th[(th.domain == d) & th.session_id.isin(firsts)]
        if len(t) > 2:
            out["reliability"][d] = {"eap": round(st.eap_reliability(t.theta, t.se), 4), "n": len(t)}
    g1 = [s for s in full if s in firsts]
    if len(g1) > 2:
        out["reliability"]["global"] = {"eap": round(st.eap_reliability(glob[g1], glob_se[g1]), 4), "n": len(g1)}

    # Teste-reteste: primeira e segunda sessão completas, mesma modalidade
    pairs = []
    for _, g in meta.loc[list(full)].sort_values("session_order").groupby(["research_id", "mode"]):
        if len(g) >= 2:
            pairs.append([glob[g.index[0]], glob[g.index[1]]])
    if len(pairs) >= 10:
        r, lo, hi = st.icc21(pairs)
        out["reliability"]["testRetest"] = {"icc21": round(r, 4), "ci95": [round(lo, 4), round(hi, 4)], "n": len(pairs)}

    # DIF: cada categoria com amostra suficiente contra as demais
    thd = th.set_index(["session_id", "domain"]).theta
    b2 = base.copy()
    b2["theta"] = thd.reindex(pd.MultiIndex.from_frame(b2[["session_id", "domain"]])).to_numpy()
    tests = []
    for var in ("sex", "education", "region", "native_language"):
        if var not in b2:
            continue
        known = b2[b2[var].notna() & (b2[var] != "")]
        for level in sorted(known[var].unique()):
            for i, g in known.groupby("item_id"):
                f = g[var] == level
                if f.sum() < MIN_DIF or (~f).sum() < MIN_DIF:
                    continue
                mh = st.mantel_haenszel(g.correct, f, g.theta)
                if mh["class"] is None:
                    continue
                tests.append({"itemId": i, "variable": var, "focal": str(level), **mh, **{f"lr_{k}": v for k, v in st.logistic_dif(g.correct, f, g.theta).items()}})
    if tests:
        q = st.benjamini_hochberg([t["lr_p"] for t in tests])
        for t, v in zip(tests, q):
            t["lr_q"] = float(v)
            if t["class"] != "A" or (v < 0.05 and t["lr_deltaR2"] >= 0.035):
                out["dif"].append({k: round(x, 4) if isinstance(x, float) else x for k, x in t.items()})
    out["difTests"] = len(tests)

    # Normas: só sessões completas em que todos os itens estão calibrados
    ok = [s for s in g1 if allcal[s]]
    m2 = meta.loc[ok]
    for (lo, hi) in BANDS:
        for mode in ("express", "complete", "advanced"):
            ss = m2.index[(m2.age_years.between(lo, hi)) & (m2["mode"] == mode)]
            if len(ss) < 30:
                continue
            band = {"ageMin": lo, "ageMax": hi, "mode": mode, "scales": {"global": st.norm_band(glob[ss])}}
            for d in DOMAINS:
                band["scales"][d] = st.norm_band(wide.loc[ss, d])
            band["n"] = len(ss)
            band["sufficient"] = band["scales"]["global"]["sufficient"]
            out["norms"].append(band)

    if external is not None and len(g1):
        gg = pd.DataFrame({"research_id": meta.loc[g1].research_id, "g": glob[g1]})
        for inst, e in external.groupby("instrument"):
            j = gg.merge(e.drop_duplicates("research_id"), on="research_id")
            if len(j) >= 30:
                out["convergent"].append({"instrument": inst, **st.convergent(j.g, j.score)})
    return out


def markdown(o: dict) -> str:
    ncal = sum(i["status"] == "calibrated" for i in o["items"])
    L = ["# Relatório de calibração", "", f"Origem: **{o['source']}** · Banco `{o['bankVersion']}` · {o['date']}", "",
         f"{o['participants']} participantes, {o['responses']} respostas. {ncal} de {len(o['items'])} itens analisados atingem os critérios.", "", "## Itens para revisão", ""]
    L += [f"- `{i['itemId']}`: {'; '.join(i['flags'])}" for i in o["items"] if i["flags"]] or ["Nenhum."]
    L += ["", f"## Funcionamento diferencial ({o['difTests']} testes)", ""]
    L += [f"- `{d['itemId']}` · {d['variable']} = {d['focal']}: classe {d['class']}, Δ = {d['delta']:.2f}, q = {d['lr_q']:.3f}" for d in o["dif"]] or ["Nenhum item sinalizado (ou amostra insuficiente)."]
    L += ["", "## Confiabilidade", ""] + [f"- {k}: {json.dumps(v, ensure_ascii=False)}" for k, v in o["reliability"].items()]
    L += ["", "## Validade convergente", ""] + ([f"- {c['instrument']}: r = {c['r']:.2f} [{c['ci95'][0]:.2f}; {c['ci95'][1]:.2f}], n = {c['n']}" for c in o["convergent"]] or ["Sem dados suficientes."])
    L += ["", "## Normas", ""] + ([f"- {b['ageMin']}–{b['ageMax']} anos, {b['mode']}: n = {b['n']}, {'suficiente' if b['sufficient'] else 'INSUFICIENTE'}" for b in o["norms"]] or ["Sem dados suficientes."])
    return "\n".join(L) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--responses", required=True)
    ap.add_argument("--external")
    ap.add_argument("--out", required=True)
    ap.add_argument("--report")
    ap.add_argument("--source", default="dados reais")
    a = ap.parse_args()
    o = run(pd.read_csv(a.responses), json.loads(BANK.read_text(encoding="utf-8")), pd.read_csv(a.external) if a.external else None, a.source)
    Path(a.out).write_text(json.dumps(o, ensure_ascii=False, indent=1), encoding="utf-8")
    if a.report:
        Path(a.report).write_text(markdown(o), encoding="utf-8")
    print(f"{len(o['items'])} itens analisados, {sum(i['status'] == 'calibrated' for i in o['items'])} calibrados → {a.out}")


if __name__ == "__main__":
    main()
