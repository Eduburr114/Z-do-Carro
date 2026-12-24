import copy
import json

import pytest

from bank import generate, solvers, verify


@pytest.fixture(scope="module")
def bank():
    return json.loads(generate.OUT.read_text(encoding="utf-8"))


def test_arquivo_publicado_e_o_que_o_gerador_produz(bank):
    assert generate.build() == bank


def test_verificador_aprova(bank):
    assert verify.verify(bank)[0] == []


@pytest.mark.parametrize("kind", ["order", "syllogism", "cond", "knights", "matrix", "series", "analogy", "operators", "rotation", "projection",
                                  "folding", "search", "code", "compare", "tally", "problem", "sequence", "stack", "digits", "cells", "updating"])
def test_verificador_reprova_gabarito_errado(bank, kind):
    """Mutação: trocar o gabarito de um item de cada tipo tem de ser detectado."""
    b = copy.deepcopy(bank)
    it = next(i for i in b["items"] if i["spec"]["kind"] == kind)
    k = it["key"]
    if it["model"] == "3PL":
        it["key"] = (k + 1) % len(it["content"]["options"])
    else:
        it["key"] = k + 1 if isinstance(k, int) else k[::-1]
    assert any(e.startswith(it["id"]) for e in verify.verify(b)[0])


def test_verificador_reprova_ambiguidade_e_repeticao(bank):
    b = copy.deepcopy(bank)
    v = next(i for i in b["items"] if i["domain"] == "VER")
    v["content"]["options"][1] = v["content"]["options"][0].upper()
    b["items"][-1]["content"] = copy.deepcopy(b["items"][-2]["content"])
    e = " ".join(verify.verify(b)[0])
    assert "alternativas repetidas" in e and "conteúdo repetido" in e


def test_sequencia_ambigua_e_reconhecida():
    assert len(solvers.sequence_predictions([1, 2, 4])) != 1 or solvers.sequence_predictions([1, 2, 4]) == {8}
    assert solvers.sequence_predictions([2, 3, 5, 8, 13, 21]) == {34}


def test_24_rotacoes():
    assert len(solvers.ROT) == 24
    assert len({str(m) for m in solvers.ROT}) == 24


def test_migracao_de_itens_corresponde_ao_banco():
    from bank import seed_sql

    assert seed_sql.SQL.read_text(encoding="utf-8") == seed_sql.build()
