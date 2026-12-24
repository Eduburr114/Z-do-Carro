"""Gera tests/fixtures/irt.json, que o motor em TypeScript precisa reproduzir."""
import json
from pathlib import Path

import numpy as np

from . import irt

if __name__ == "__main__":
    r = np.random.default_rng(7)
    cases = []
    for _ in range(40):
        n = int(r.integers(1, 30))
        a, b = r.uniform(0.4, 2.5, n), r.uniform(-3, 3, n)
        c = np.where(r.random(n) < 0.5, 0, r.uniform(0.1, 0.5, n))
        x = (r.random(n) < irt.prob(r.normal(), a, b, c)).astype(int)
        th, se, lo, hi = irt.eap(x, a, b, c)
        cases.append({"a": a.tolist(), "b": b.tolist(), "c": c.tolist(), "x": x.tolist(), "theta": th, "se": se, "lo": lo, "hi": hi,
                      "lz": irt.lz(x, th, a, b, c), "info": float(irt.info(th, a, b, c).sum())})
    f = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "irt.json"
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(cases) + "\n")
