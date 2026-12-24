"""Todos os dados destes testes são simulados."""
import json

import numpy as np
import pandas as pd
import pytest

from cognitus_psych import __main__ as cli
from cognitus_psych import stats as st
from cognitus_psych.calibrate import fit, judge
from cognitus_psych.irt import eap, info, prob


def simulate(n, k, three, seed=0):
    r = np.random.default_rng(seed)
    a, b = r.lognormal(np.log(1.3), 0.25, k), r.uniform(-1.8, 1.8, k)
    c = np.full(k, 0.2 if three else 0.0)
    t = r.normal(size=n)
    return (r.random((n, k)) < prob(t[:, None], a, b, c)).astype(float), a, b, c, t


def test_informacao_confere_com_derivada_numerica():
    a, b, c, t, h = 1.4, 0.3, 0.2, 0.7, 1e-5
    p = prob(t, a, b, c)
    d = (prob(t + h, a, b, c) - prob(t - h, a, b, c)) / (2 * h)
    assert info(t, a, b, c) == pytest.approx(d**2 / (p * (1 - p)), rel=1e-6)


def test_eap_nao_diverge_com_tudo_certo_ou_errado():
    for x in (1, 0):
        m, s, lo, hi = eap([x] * 10, [1.2] * 10, np.linspace(-2, 2, 10), [0.2] * 10)
        assert abs(m) < 4 and 0 < s < 1 and lo < m < hi


@pytest.mark.parametrize("three", [False, True])
def test_calibracao_recupera_parametros(three):
    x, a, b, c, _ = simulate(3000, 25, three)
    f = fit(x, c)
    assert f.converged
    assert np.corrcoef(f.b, b)[0, 1] > 0.98
    assert np.sqrt(np.mean((f.b - b) ** 2)) < (0.18 if three else 0.10)
    assert np.sqrt(np.mean((f.a - a) ** 2)) < (0.25 if three else 0.12)


def test_erros_padrao_cobrem_o_valor_verdadeiro():
    hit = []
    for s in range(6):
        x, a, b, c, _ = simulate(1000, 20, False, seed=s)
        f = fit(x, c)
        hit += list(np.abs(f.b - b) < 1.96 * f.se_b) + list(np.abs(f.a - a) < 1.96 * f.se_a)
    assert 0.90 <= np.mean(hit) <= 0.99


def test_calibracao_com_dados_ausentes():
    x, _, b, c, _ = simulate(4000, 30, False, seed=3)
    x[np.random.default_rng(1).random(x.shape) < 0.5] = np.nan
    f = fit(x, c)
    assert np.sqrt(np.mean((f.b - b) ** 2)) < 0.15


def test_confere_com_estimador_independente():
    girth = pytest.importorskip("girth")
    x, _, _, c, _ = simulate(2000, 20, False, seed=5)
    g = girth.twopl_mml(x.T.astype(int))
    f = fit(x, c)
    assert np.abs(f.b - g["Difficulty"]).max() < 0.12
    assert np.corrcoef(f.a, g["Discrimination"])[0, 1] > 0.98


def test_item_ruim_e_sinalizado():
    x, _, _, c, _ = simulate(1500, 15, False, seed=2)
    x[:, 0] = np.random.default_rng(0).integers(0, 2, len(x))  # ruído puro
    f = fit(x, c)
    status, flags = judge(f, 0, "2PL")
    assert status == "provisional" and any("discriminação" in s for s in flags)
    assert judge(f, 1, "2PL")[0] == "calibrated"


def test_dif_detecta_so_quando_existe():
    r = np.random.default_rng(4)
    n = 4000
    g = r.random(n) < 0.5
    t = r.normal(size=n) - 0.5 * g  # grupos com médias diferentes: impacto, não DIF
    y0 = r.random(n) < prob(t, 1.2, 0.0)
    y1 = r.random(n) < prob(t, 1.2, 0.0 + 0.9 * g)
    est = t + r.normal(size=n) * 0.2
    assert st.mantel_haenszel(y0, g, est)["class"] == "A"
    bad = st.mantel_haenszel(y1, g, est)
    assert bad["class"] == "C" and bad["delta"] < 0  # desfavorece o grupo focal
    assert st.logistic_dif(y1, g, est)["p"] < 1e-6


def test_confiabilidade_valores_conhecidos():
    # Shrout e Fleiss (1979), tabela 2: CCI(2,1) = 0,29
    sf = [[9, 2, 5, 8], [6, 1, 3, 2], [8, 4, 6, 8], [7, 1, 2, 6], [10, 5, 6, 9], [6, 2, 4, 7]]
    r, lo, hi = st.icc21(sf)
    assert r == pytest.approx(0.29, abs=0.005) and lo == pytest.approx(0.02, abs=0.01) and hi == pytest.approx(0.76, abs=0.01)
    rng = np.random.default_rng(0)
    f = rng.normal(size=(20000, 1))
    x = 0.7 * f + np.sqrt(0.51) * rng.normal(size=(20000, 6))  # tau-equivalente: alfa = ômega = 0,8522
    assert st.alpha(x) == pytest.approx(0.8522, abs=0.01)
    assert st.omega(x) == pytest.approx(0.8522, abs=0.01)


def test_benjamini_hochberg():
    np.testing.assert_allclose(st.benjamini_hochberg([0.01, 0.04, 0.03, 0.005]), [0.02, 0.04, 0.04, 0.02])


def fake_export(n, seed=0, per=12):
    bank = json.loads(cli.BANK.read_text(encoding="utf-8"))
    r = np.random.default_rng(seed)
    by = {}
    for i in bank["items"]:
        by.setdefault(i["domain"], []).append(i)
    rows = []
    for s in range(n):
        g = r.normal()
        meta = {"session_id": f"s{s}", "research_id": f"p{s}", "session_order": s, "mode": "complete", "age_years": int(r.integers(25, 35)), "sex": r.choice(["F", "M"]),
                "education": r.choice(["medio", "superior"]), "region": "", "native_language": "pt", "extended_time": False}
        for d, its in by.items():
            t = 0.8 * g + 0.6 * r.normal()
            for i in r.choice(len(its), per, replace=False):
                p = its[i]["params"]
                rows.append({**meta, "item_id": its[i]["id"], "domain": d, "correct": int(r.random() < prob(t, p["a"], p["b"], p["c"])), "rt_ms": 9000, "valid": True})
    return pd.DataFrame(rows), bank


def test_pipeline_completo_com_exportacao_simulada():
    df, bank = fake_export(400)
    o = cli.run(df, bank, source="SIMULADO")
    assert len(o["items"]) == 400 and o["participants"] == 400
    # ~96 respostas por item: abaixo do mínimo, nada pode sair de provisório e nenhuma norma pode surgir
    assert all(i["status"] == "provisional" for i in o["items"]) and o["norms"] == []
    assert "amostra insuficiente" in cli.markdown(o)
    json.dumps(o, allow_nan=False)
