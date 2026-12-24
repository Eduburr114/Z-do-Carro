"""Calibração por máxima verossimilhança marginal com EM (Bock e Aitkin, 1981).

Uma escala por domínio, θ ~ N(0, 1). Células ausentes (itens não aplicados) ficam
fora da verossimilhança, o que é correto quando a ausência depende só das respostas
observadas, como num teste adaptativo. Priores fracos estabilizam `a` e `c`.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.optimize import minimize

from .irt import prob

Q = np.linspace(-5, 5, 61)
W = np.exp(-0.5 * Q**2)
W /= W.sum()

LOGA_MEAN, LOGA_SD, B_SD, C_WEIGHT = np.log(1.2), 0.5, 2.0, 20.0


@dataclass
class Calibration:
    a: np.ndarray
    b: np.ndarray
    c: np.ndarray
    se_a: np.ndarray
    se_b: np.ndarray
    se_c: np.ndarray
    n: np.ndarray
    rmsd: np.ndarray
    q3_max: np.ndarray
    loglik: float
    iterations: int
    converged: bool


def _unpack(v, three):
    a, b = np.exp(v[0]), v[1]
    return a, b, (1 / (1 + np.exp(-v[2])) if three else 0.0)


def _neg_post(v, r, n, c0):
    """Menos a log-posteriori esperada do item e o gradiente."""
    three = c0 > 0
    a, b, c = _unpack(v, three)
    s = 1 / (1 + np.exp(-a * (Q - b)))
    p = np.clip(c + (1 - c) * s, 1e-9, 1 - 1e-9)
    f = -(r * np.log(p) + (n - r) * np.log(1 - p)).sum()
    f += (v[0] - LOGA_MEAN) ** 2 / (2 * LOGA_SD**2) + b**2 / (2 * B_SD**2)
    d = (r - n * p) / (p * (1 - p))
    ds = (1 - c) * s * (1 - s)
    g = [-(d * ds * a * (Q - b)).sum() + (v[0] - LOGA_MEAN) / LOGA_SD**2, (d * ds * a).sum() + b / B_SD**2]
    if three:
        f -= C_WEIGHT * (c0 * np.log(c) + (1 - c0) * np.log(1 - c))
        g.append(-(d * (1 - s) * c * (1 - c)).sum() - C_WEIGHT * (c0 - c))
    return f, np.array(g)


def fit(x: np.ndarray, c_prior: np.ndarray, max_iter: int = 500, tol: float = 1e-4) -> Calibration:
    """x: pessoas × itens, com 1, 0 ou NaN. c_prior: 0 → 2PL; > 0 → 3PL com priori centrada nesse valor."""
    x = np.asarray(x, float)
    c_prior = np.asarray(c_prior, float)
    n_items = x.shape[1]
    seen = ~np.isnan(x)
    x1 = np.where(seen, x, 0.0)
    x0 = np.where(seen, 1 - x1, 0.0)
    prop = np.clip(np.nanmean(np.where(seen.any(0), x, 0.5), axis=0), 0.02, 0.98)
    v = np.zeros((n_items, 3))
    v[:, 0] = LOGA_MEAN
    v[:, 1] = -np.log(prop / (1 - prop)) / 1.2
    v[:, 2] = np.log(np.clip(c_prior, 1e-3, None) / (1 - np.clip(c_prior, 1e-3, None)))

    def pmat():
        a = np.exp(v[:, 0])
        c = np.where(c_prior > 0, 1 / (1 + np.exp(-v[:, 2])), 0.0)
        return np.clip(prob(Q[:, None], a, v[:, 1], c), 1e-9, 1 - 1e-9)

    def estep():
        p = pmat()
        ll = x1 @ np.log(p).T + x0 @ np.log(1 - p).T
        m = ll.max(axis=1, keepdims=True)
        post = np.exp(ll - m) * W
        tot = post.sum(axis=1, keepdims=True)
        return post / tot, float((np.log(tot) + m).sum())

    ll, conv, it = -np.inf, False, 0
    for it in range(1, max_iter + 1):
        post, ll = estep()
        r, n = post.T @ x1, post.T @ seen
        old = v.copy()
        for j in range(n_items):
            k = 3 if c_prior[j] > 0 else 2
            bounds = [(np.log(0.05), np.log(5)), (-6, 6), (-7, 0.5)][:k]
            v[j, :k] = minimize(_neg_post, v[j, :k], args=(r[:, j], n[:, j], c_prior[j]), jac=True, method="L-BFGS-B", bounds=bounds).x
        if np.abs(v - old).max() < tol:
            conv = True
            break
    post, ll = estep()
    a = np.exp(v[:, 0])
    b = v[:, 1].copy()
    c = np.where(c_prior > 0, 1 / (1 + np.exp(-v[:, 2])), 0.0)
    p = pmat()

    # Erros-padrão: produto cruzado dos escores marginais individuais (bloco do item) + curvatura da priori
    se = np.full((n_items, 3), np.nan)
    for j in range(n_items):
        s = 1 / (1 + np.exp(-a[j] * (Q - b[j])))
        ds = (1 - c[j]) * s * (1 - s)
        dp = [ds * (Q - b[j]), -ds * a[j]] + ([1 - s] if c_prior[j] > 0 else [])
        rows = seen[:, j]
        res = x[rows, j][:, None] - p[:, j][None, :]
        res = res / (p[:, j] * (1 - p[:, j]))
        score = np.stack([(post[rows] * res * d).sum(axis=1) for d in dp], axis=1)
        h = score.T @ score
        prior = [1 / (LOGA_SD * a[j]) ** 2, 1 / B_SD**2] + ([C_WEIGHT / (c[j] * (1 - c[j]))] if c_prior[j] > 0 else [])
        h += np.diag(prior)
        se[j, : len(dp)] = np.sqrt(np.diag(np.linalg.inv(h)))

    # RMSD entre curva observada e esperada, ponderado pela distribuição de quem respondeu
    r, n = post.T @ x1, post.T @ seen
    w = n / np.maximum(n.sum(axis=0), 1e-9)
    obs = np.divide(r, n, out=np.zeros_like(r), where=n > 1e-9)
    rmsd = np.sqrt((w * (obs - p) ** 2).sum(axis=0))

    # Q3 de Yen: correlação de resíduos entre pares com ao menos 100 respondentes em comum
    eap = post @ Q
    resid = np.where(seen, x1 - prob(eap[:, None], a, b, c), np.nan)
    q3 = np.full(n_items, np.nan)
    for j in range(n_items):
        best = []
        for k in range(n_items):
            both = seen[:, j] & seen[:, k]
            if k != j and both.sum() >= 100:
                best.append(np.corrcoef(resid[both, j], resid[both, k])[0, 1])
        if best:
            q3[j] = best[int(np.argmax(np.abs(best)))]
    return Calibration(a, b, c, se[:, 0], se[:, 1], se[:, 2], seen.sum(axis=0), rmsd, q3, ll, it, conv)


MIN_N = {"2PL": 200, "3PL": 500}


def judge(cal: Calibration, j: int, model: str) -> tuple[str, list[str]]:
    """Situação do item e motivos de revisão. Critérios documentados em docs/PSICOMETRIA.md."""
    flags = []
    if cal.n[j] < MIN_N[model]:
        flags.append(f"amostra insuficiente ({cal.n[j]} de {MIN_N[model]})")
    if cal.a[j] < 0.5:
        flags.append(f"baixa discriminação (a = {cal.a[j]:.2f})")
    if cal.se_b[j] > 0.35:
        flags.append(f"dificuldade imprecisa (EP = {cal.se_b[j]:.2f})")
    if abs(cal.b[j]) > 4:
        flags.append(f"dificuldade extrema (b = {cal.b[j]:.2f})")
    if cal.rmsd[j] > 0.1:
        flags.append(f"desajuste ao modelo (RMSD = {cal.rmsd[j]:.2f})")
    if np.isfinite(cal.q3_max[j]) and abs(cal.q3_max[j]) > 0.3:
        flags.append(f"dependência local (Q3 = {cal.q3_max[j]:.2f})")
    return ("calibrated" if not flags else "provisional"), flags
