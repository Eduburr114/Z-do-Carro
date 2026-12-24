"""Confiabilidade, validade convergente, funcionamento diferencial e normas."""
from __future__ import annotations

import numpy as np
from scipy import optimize, stats

# ------------------------------------------------------------------- confiabilidade


def alpha(x) -> float:
    x = np.asarray(x, float)
    k = x.shape[1]
    return float(k / (k - 1) * (1 - x.var(axis=0, ddof=1).sum() / x.sum(axis=1).var(ddof=1)))


def omega(x, iters: int = 500) -> float:
    """Ômega total de um fator, por fatoração de eixos principais."""
    r = np.corrcoef(np.asarray(x, float), rowvar=False)
    h = 1 - 1 / np.diag(np.linalg.inv(r))
    load = np.zeros(len(r))
    for _ in range(iters):
        m = r.copy()
        np.fill_diagonal(m, h)
        w, v = np.linalg.eigh(m)
        new = v[:, -1] * np.sqrt(max(w[-1], 0))
        if np.abs(new**2 - h).max() < 1e-8:
            load = new
            break
        load, h = new, np.clip(new**2, 0, 0.999)
    s = load.sum() ** 2
    return float(s / (s + (1 - load**2).sum()))


def eap_reliability(theta, se) -> float:
    """Confiabilidade empírica dos escores EAP: var(θ̂) / (var(θ̂) + média(EP²))."""
    v = np.var(theta, ddof=1)
    return float(v / (v + np.mean(np.square(se))))


def icc21(x) -> tuple[float, float, float]:
    """CCI(2,1), concordância absoluta, com IC de 95% (Shrout e Fleiss, 1979; McGraw e Wong, 1996)."""
    x = np.asarray(x, float)
    n, k = x.shape
    g = x.mean()
    msr = k * ((x.mean(1) - g) ** 2).sum() / (n - 1)
    msc = n * ((x.mean(0) - g) ** 2).sum() / (k - 1)
    mse = ((x - x.mean(1, keepdims=True) - x.mean(0, keepdims=True) + g) ** 2).sum() / ((n - 1) * (k - 1))
    r = (msr - mse) / (msr + (k - 1) * mse + k * (msc - mse) / n)
    a = k * r / (n * (1 - r))
    b = 1 + k * r * (n - 1) / (n * (1 - r))
    v = (a * msc + b * mse) ** 2 / ((a * msc) ** 2 / (k - 1) + (b * mse) ** 2 / ((n - 1) * (k - 1)))
    fl, fu = stats.f.ppf(0.975, n - 1, v), stats.f.ppf(0.975, v, n - 1)
    lo = n * (msr - fl * mse) / (fl * (k * msc + (k * n - k - n) * mse) + n * msr)
    hi = n * (fu * msr - mse) / (k * msc + (k * n - k - n) * mse + n * fu * msr)
    return float(r), float(lo), float(hi)


# ---------------------------------------------------------------- validade convergente


def convergent(x, y, rel_x: float | None = None, rel_y: float | None = None) -> dict:
    x, y = np.asarray(x, float), np.asarray(y, float)
    ok = np.isfinite(x) & np.isfinite(y)
    n = int(ok.sum())
    if n < 4:
        raise ValueError("são necessários ao menos 4 pares")
    r = float(np.corrcoef(x[ok], y[ok])[0, 1])
    z, h = np.arctanh(r), 1.96 / np.sqrt(n - 3)
    out = {"n": n, "r": r, "ci95": [float(np.tanh(z - h)), float(np.tanh(z + h))]}
    if rel_x and rel_y:
        out["disattenuated"] = float(r / np.sqrt(rel_x * rel_y))
    return out


# ------------------------------------------------------------------------------- DIF


def mantel_haenszel(correct, focal, theta, strata: int = 8) -> dict:
    """Mantel-Haenszel com classes do ETS. Pareamento por faixas de θ."""
    y, g, t = np.asarray(correct, float), np.asarray(focal, bool), np.asarray(theta, float)
    edges = np.unique(np.quantile(t, np.linspace(0, 1, strata + 1)[1:-1]))
    s = np.digitize(t, edges)
    num = den = o = e = v = 0.0
    pr = ps = qs = 0.0
    for k in np.unique(s):
        m = s == k
        a = (y[m] * ~g[m]).sum()
        b = ((1 - y[m]) * ~g[m]).sum()
        c = (y[m] * g[m]).sum()
        d = ((1 - y[m]) * g[m]).sum()
        n = a + b + c + d
        if a + b == 0 or c + d == 0 or n < 2:
            continue
        num += a * d / n
        den += b * c / n
        o += a
        e += (a + b) * (a + c) / n
        v += (a + b) * (c + d) * (a + c) * (b + d) / (n**2 * (n - 1))
        pr += (a + d) / n * a * d / n
        ps += (a + d) / n * b * c / n + (b + c) / n * a * d / n
        qs += (b + c) / n * b * c / n
    if num == 0 or den == 0 or v == 0:
        return {"class": None, "delta": None, "p": None}
    delta = -2.35 * np.log(num / den)
    chi = max(abs(o - e) - 0.5, 0) ** 2 / v
    p = float(stats.chi2.sf(chi, 1))
    se = 2.35 * np.sqrt(pr / (2 * num**2) + ps / (2 * num * den) + qs / (2 * den**2))
    big = abs(delta) >= 1.5 and abs(delta) - 1.645 * se > 1
    cls = "A" if p >= 0.05 or abs(delta) < 1 else "C" if big else "B"
    return {"class": cls, "delta": float(delta), "se": float(se), "p": p}


def logistic_dif(correct, focal, theta) -> dict:
    """Regressão logística (Swaminathan e Rogers, 1990): teste conjunto de DIF uniforme e não uniforme."""
    y, g, t = (np.asarray(v, float) for v in (correct, focal, theta))
    n = len(y)

    def ll(cols):
        x = np.column_stack(cols)
        f = lambda w: np.logaddexp(0, x @ w).sum() - y @ (x @ w)  # noqa: E731
        j = lambda w: x.T @ (1 / (1 + np.exp(-(x @ w))) - y)  # noqa: E731
        return -optimize.minimize(f, np.zeros(x.shape[1]), jac=j, method="BFGS").fun

    one = np.ones(n)
    l0, l1, l3 = ll([one]), ll([one, t]), ll([one, t, g, t * g])
    r2 = lambda l: (1 - np.exp(2 * (l0 - l) / n)) / (1 - np.exp(2 * l0 / n))  # noqa: E731,E741
    return {"p": float(stats.chi2.sf(2 * (l3 - l1), 2)), "deltaR2": float(r2(l3) - r2(l1))}


def benjamini_hochberg(p) -> np.ndarray:
    p = np.asarray(p, float)
    o = np.argsort(p)
    q = p[o] * len(p) / np.arange(1, len(p) + 1)
    out = np.empty_like(q)
    out[o] = np.minimum(np.minimum.accumulate(q[::-1])[::-1], 1)
    return out


# ---------------------------------------------------------------------------- normas

MIN_NORM_N = 200


def norm_band(scores) -> dict:
    """Média e desvio com IC de 95%. Mede também o afastamento da normalidade, que o QI por desvio supõe."""
    s = np.asarray(scores, float)
    n = len(s)
    m, sd = float(s.mean()), float(s.std(ddof=1))
    t = stats.t.ppf(0.975, n - 1) * sd / np.sqrt(n)
    lo, hi = (float(sd * np.sqrt((n - 1) / stats.chi2.ppf(q, n - 1))) for q in (0.975, 0.025))
    return {"n": n, "mean": m, "sd": sd, "meanCi95": [m - t, m + t], "sdCi95": [lo, hi],
            "skew": float(stats.skew(s)), "excessKurtosis": float(stats.kurtosis(s)), "sufficient": n >= MIN_NORM_N}
