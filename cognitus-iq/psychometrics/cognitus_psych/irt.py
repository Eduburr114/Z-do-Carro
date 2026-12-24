"""Teoria de Resposta ao Item: modelos logísticos de 2 e 3 parâmetros (D = 1) e EAP.

É a implementação de referência. O motor em TypeScript é testado contra ela.
"""
from __future__ import annotations

import numpy as np

GRID = np.linspace(-6, 6, 121)
PRIOR = np.exp(-0.5 * GRID**2)
PRIOR /= PRIOR.sum()


def prob(theta, a, b, c=0.0):
    return c + (1 - c) / (1 + np.exp(-np.asarray(a) * (np.asarray(theta) - b)))


def info(theta, a, b, c=0.0):
    """Informação de Fisher do modelo 3PL (com c = 0, a do 2PL)."""
    p = prob(theta, a, b, c)
    return np.asarray(a) ** 2 * ((p - c) / (1 - c)) ** 2 * (1 - p) / p


def eap(x, a, b, c):
    """Média, desvio-padrão e IC de 95% (quantis 2,5 e 97,5) da distribuição a posteriori."""
    x, a, b, c = (np.asarray(v, float) for v in (x, a, b, c))
    p = prob(GRID[:, None], a, b, c)
    ll = (x * np.log(p) + (1 - x) * np.log(1 - p)).sum(axis=1)
    w = np.exp(ll - ll.max()) * PRIOR
    w /= w.sum()
    m = float(w @ GRID)
    sd = float(np.sqrt(w @ (GRID - m) ** 2))
    cdf = np.cumsum(w) - w / 2
    lo, hi = np.interp([0.025, 0.975], cdf, GRID)
    return m, sd, float(lo), float(hi)


def lz(x, theta, a, b, c):
    """Ajuste da pessoa (Drasgow, Levine e Williams, 1985)."""
    p = prob(theta, a, b, c)
    x = np.asarray(x, float)
    lp, lq = np.log(p), np.log(1 - p)
    l0 = (x * lp + (1 - x) * lq).sum()
    e = (p * lp + (1 - p) * lq).sum()
    v = (p * (1 - p) * (lp - lq) ** 2).sum()
    return float((l0 - e) / np.sqrt(v))
