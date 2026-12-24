"""Raciocínio quantitativo: sequências e problemas.

Cada problema traz o gabarito obtido por dedução e uma função `check` que chega ao
valor por outro caminho (simulação exata, contagem ou busca)."""
from __future__ import annotations

from datetime import datetime, timedelta
from fractions import Fraction as F
from itertools import combinations, permutations, product
from math import factorial

SEQUENCES: dict[int, list[tuple[list[int], int, str]]] = {
    1: [
        ([4, 7, 10, 13, 16], 19, "Soma-se 3 a cada termo."),
        ([50, 44, 38, 32, 26], 20, "Subtrai-se 6 a cada termo."),
        ([3, 6, 12, 24, 48], 96, "Cada termo é o dobro do anterior."),
        ([5, 6, 8, 11, 15], 20, "As diferenças crescem de 1 em 1: +1, +2, +3, +4, +5."),
    ],
    2: [
        ([2, 5, 10, 17, 26], 37, "Quadrados mais 1: 1²+1, 2²+1, ... 6²+1. As diferenças são 3, 5, 7, 9, 11."),
        ([2, 6, 18, 54, 162], 486, "Cada termo é o triplo do anterior."),
        ([3, 5, 10, 12, 17, 19, 24], 26, "Alternam-se +2 e +5."),
        ([640, 320, 160, 80, 40], 20, "Cada termo é a metade do anterior."),
    ],
    3: [
        ([2, 3, 5, 8, 13, 21], 34, "Cada termo é a soma dos dois anteriores."),
        ([3, 7, 15, 31, 63], 127, "Cada termo é o dobro do anterior mais 1."),
        ([1, 20, 4, 17, 7, 14, 10], 11, "Duas sequências intercaladas: 1, 4, 7, 10 (+3) e 20, 17, 14, 11 (−3)."),
        ([7, 9, 13, 21, 37], 69, "As diferenças dobram: +2, +4, +8, +16, +32."),
    ],
    4: [
        ([5, 13, 37, 109, 325], 973, "Cada termo é o triplo do anterior menos 2."),
        ([2, 3, 6, 6, 18, 12, 54, 24], 162, "Duas sequências intercaladas: 2, 6, 18, 54 (×3) e 3, 6, 12, 24 (×2)."),
        ([1, 2, 5, 12, 29, 70], 169, "Cada termo é o dobro do anterior mais o que veio antes dele: 2·70 + 29."),
        ([3, 6, 8, 16, 18, 36, 38], 76, "Alternam-se ×2 e +2."),
    ],
    5: [
        ([1, 2, 4, 7, 12, 20, 33], 54, "Cada termo é a soma dos dois anteriores mais 1."),
        ([0, 6, 24, 60, 120, 210], 336, "n³ − n para n = 1, 2, 3...: 7³ − 7 = 336."),
        ([1, 1, 3, 5, 11, 21, 43], 85, "Cada termo é o anterior mais o dobro do que veio antes dele: 43 + 2·21."),
        ([2, 3, 7, 22, 89, 446], 2677, "Multiplica-se por 1, 2, 3, 4, 5, 6 e soma-se 1: 446·6 + 1."),
    ],
}


def _clock():
    t = datetime(2026, 1, 1, 14, 35) + timedelta(minutes=110)
    return t.strftime("%H:%M")


def _two_sixes():
    # E0 = 1 + 1/6·E1 + 5/6·E0 ; E1 = 1 + 5/6·E0 — resolvido por iteração exata do sistema
    # E0/6 = 1 + E1/6  →  E0 = 6 + E1 ; E1 = 1 + 5/6(6 + E1)
    e1 = (1 + F(5, 6) * 6) / (1 - F(5, 6))
    return 6 + e1


def _dyck(n):
    ways = {0: 1}
    for _ in range(2 * n):
        nxt: dict[int, int] = {}
        for h, w in ways.items():
            for d in (1, -1):
                if h + d >= 0:
                    nxt[h + d] = nxt.get(h + d, 0) + w
        ways = nxt
    return ways[0]


def _clock_angle():
    h = (3 + F(40, 60)) * 30
    m = F(40) * 6
    d = abs(h - m) % 360
    return min(d, 360 - d)


# (enunciado, resposta, distratores ou None para resposta digitada, explicação, check)
PROBLEMS: dict[int, list[tuple]] = {
    1: [
        ("Um caderno custa R$ 7 e um lápis custa R$ 2. Quantos reais custam 3 cadernos e 4 lápis?", 29, None,
         "3·7 + 4·2 = 21 + 8 = 29.", lambda: sum([7] * 3 + [2] * 4)),
        ("Qual é a média dos números 6, 8 e 13?", 9, None, "(6 + 8 + 13)/3 = 27/3 = 9.", lambda: F(6 + 8 + 13, 3)),
        ("Numa turma de 24 alunos, um terço usa óculos. Quantos alunos não usam óculos?", 16, None,
         "Um terço de 24 é 8; restam 16.", lambda: sum(1 for i in range(24) if i % 3)),
        ("Quanto é 25% de 80?", 20, None, "25% é um quarto; 80/4 = 20.", lambda: F(25, 100) * 80),
        ("Uma receita para 4 pessoas leva 300 g de farinha. Quantos gramas são necessários para 10 pessoas?", 750, None,
         "300/4 = 75 g por pessoa; 75·10 = 750 g.", lambda: F(300, 4) * 10),
        ("Um ônibus sai às 14:35 e a viagem dura 1 hora e 50 minutos. A que horas ele chega?", "16:25",
         ["16:15", "16:35", "15:25", "16:05"], "14:35 + 1h = 15:35; + 50 min = 16:25.", _clock),
    ],
    2: [
        ("Um valor de R$ 200 recebe desconto de 20% e, depois, aumento de 20% sobre o novo valor. Qual é o valor final, em reais?", 192, None,
         "200·0,8 = 160; 160·1,2 = 192.", lambda: F(200) * F(80, 100) * F(120, 100)),
        ("Uma quantia foi dividida entre duas pessoas na razão 3 : 5. O total era R$ 64. Quantos reais recebeu quem ficou com a maior parte?", 40, None,
         "64/8 = 8 por parte; 5·8 = 40.", lambda: next(b for b in range(65) if (64 - b) * 5 == b * 3)),
        ("Mãe e filho têm juntos 50 anos. A mãe tem quatro vezes a idade do filho. Quantos anos tem a mãe?", 40, None,
         "x + 4x = 50, x = 10; a mãe tem 40.", lambda: next(m for m in range(51) if m == 4 * (50 - m))),
        ("Uma urna tem 5 bolas vermelhas, 3 azuis e 2 verdes. Retira-se uma ao acaso. Qual é a probabilidade de não ser azul?", "7/10",
         ["3/10", "1/2", "3/7", "1/3"], "7 das 10 bolas não são azuis.", lambda: str(F(sum(c != "a" for c in "vvvvvaaagg"), 10))),
        ("O comprimento de um retângulo é o dobro da largura e o perímetro é 36 cm. Qual é a área, em cm²?", 72, None,
         "6L = 36, L = 6; área = 12·6 = 72.", lambda: next(2 * w * w for w in range(1, 36) if 2 * (w + 2 * w) == 36)),
        ("Três torneiras iguais enchem um tanque em 12 horas. Quatro torneiras iguais a elas enchem o tanque em quantas horas?", 9, None,
         "O tanque exige 36 horas de torneira; 36/4 = 9.", lambda: F(3 * 12, 4)),
    ],
    3: [
        ("Dez pessoas se cumprimentam, cada uma apertando a mão de todas as outras uma única vez. Quantos apertos de mão ocorrem?", 45, None,
         "10·9/2 = 45.", lambda: len(list(combinations(range(10), 2)))),
        ("Ana faz um trabalho sozinha em 10 horas; Beto, em 15 horas. Trabalhando juntos, quantas horas levam?", 6, None,
         "1/10 + 1/15 = 1/6 do trabalho por hora.", lambda: 1 / (F(1, 10) + F(1, 15))),
        ("Quantos números inteiros de 1 a 100 são múltiplos de 3 ou de 5?", 47, None,
         "33 + 20 − 6 = 47.", lambda: sum(1 for i in range(1, 101) if i % 3 == 0 or i % 5 == 0)),
        ("Uma pessoa percorre um trajeto a 60 km/h e volta pelo mesmo caminho a 40 km/h. Qual é a velocidade média no percurso total, em km/h?", 48, None,
         "Para d km em cada sentido: 2d/(d/60 + d/40) = 48.", lambda: F(240) / (F(120, 60) + F(120, 40))),
        ("Lançam-se dois dados comuns. Qual é a probabilidade de a soma ser 8?", "5/36", ["1/6", "1/9", "1/12", "7/36"],
         "Há 5 pares: (2,6), (3,5), (4,4), (5,3), (6,2), em 36.",
         lambda: str(F(sum(a + b == 8 for a, b in product(range(1, 7), repeat=2)), 36))),
        ("Quantos litros de uma solução a 50% de sal devem ser misturados a 10 litros de uma solução a 20% para se obter uma solução a 30%?", 5, None,
         "2 + 0,5x = 0,3(10 + x), x = 5.", lambda: next(x for x in range(100) if 20 * 10 + 50 * x == 30 * (10 + x))),
    ],
    4: [
        ("Que ângulo, em graus, formam os ponteiros de um relógio às 3h40? Dê o menor dos dois ângulos.", 130, None,
         "Ponteiro das horas: 110°. Dos minutos: 240°. Diferença: 130°.", _clock_angle),
        ("Quantos anagramas diferentes tem a palavra BANANA?", 60, None, "6!/(3!·2!·1!) = 60.", lambda: len(set(permutations("BANANA")))),
        ("Quantos números de três algarismos têm soma dos algarismos igual a 5?", 15, None,
         "Fixado o primeiro algarismo de 1 a 5, há 5, 4, 3, 2 e 1 possibilidades.",
         lambda: sum(1 for i in range(100, 1000) if sum(map(int, str(i))) == 5)),
        ("De quantas maneiras 10 moedas idênticas podem ser distribuídas entre 3 pessoas, se cada uma deve receber ao menos uma?", 36, None,
         "Escolhem-se 2 divisões entre os 9 espaços: C(9, 2) = 36.",
         lambda: sum(1 for a, b, c in product(range(1, 11), repeat=3) if a + b + c == 10)),
        ("Qual é o resto da divisão de 3⁴⁷ por 7?", 5, None,
         "As potências de 3 módulo 7 repetem a cada 6; 47 deixa resto 5 por 6; 3⁵ = 243 = 7·34 + 5.", lambda: pow(3, 47, 7)),
        ("Uma condição atinge 1% de uma população. Um teste acerta 90% dos casos em quem a tem e dá falso positivo em 9% de quem não a tem. "
         "Uma pessoa sorteada dessa população testa positivo. Qual é, aproximadamente, a probabilidade de ela ter a condição?", "9%",
         ["90%", "81%", "50%", "1%"], "0,009/(0,009 + 0,0891) ≈ 0,092.",
         lambda: f"{round(100 * F(9, 1000) / (F(9, 1000) + F(99, 100) * F(9, 100)))}%"),
    ],
    5: [
        ("Em quantos zeros termina o número 250! (fatorial de 250)?", 62, None, "50 + 10 + 2 = 62 fatores 5.",
         lambda: len(str(factorial(250))) - len(str(factorial(250)).rstrip("0"))),
        ("Qual é o menor inteiro positivo que deixa resto 2 na divisão por 5, resto 3 na divisão por 7 e resto 4 na divisão por 9?", 157, None,
         "O dobro do número mais 1 é múltiplo de 5, 7 e 9: 2x + 1 = 315, x = 157.",
         lambda: next(x for x in range(1, 400) if (x % 5, x % 7, x % 9) == (2, 3, 4))),
        ("Cinco cartas foram escritas para cinco pessoas. De quantas maneiras é possível entregar uma carta a cada pessoa sem que ninguém receba a própria?", 44, None,
         "Desarranjos de 5: 120·(1 − 1 + 1/2 − 1/6 + 1/24 − 1/120) = 44.",
         lambda: sum(all(p[i] != i for i in range(5)) for p in permutations(range(5)))),
        ("Quantos subconjuntos de {1, 2, ..., 10}, contando o vazio, não contêm dois números consecutivos?", 144, None,
         "S(n) = S(n−1) + S(n−2), com S(1) = 2 e S(2) = 3; S(10) = 144.",
         lambda: sum(1 for m in range(1024) if not m & (m << 1))),
        ("Num jogo, seis pontos do time A e seis do time B foram marcados um a um, e o jogo terminou 6 a 6. "
         "Em quantas ordens possíveis de marcação o time A nunca esteve atrás no placar?", 132, None,
         "Número de Catalan: C(12, 6)/7 = 924/7 = 132.", lambda: _dyck(6)),
        ("Um dado comum é lançado até saírem dois 6 seguidos. Em média, quantos lançamentos são necessários?", 42, None,
         "E = 6 + 6² = 42.", _two_sixes),
    ],
}
