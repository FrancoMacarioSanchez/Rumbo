"""Saldos de gastos compartidos y sugerencia de pagos mínimos (por moneda)."""
from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal

CENT = Decimal("0.01")


def q(x):
    return Decimal(x).quantize(CENT, rounding=ROUND_HALF_UP)


def split_amount(total, members_weights):
    """Reparte `total` según pesos; el redondeo sobrante va al primero. Devuelve {member_id: Decimal}."""
    total = q(total)
    weights = {m: Decimal(w) for m, w in members_weights.items() if Decimal(w) > 0}
    if not weights:
        return {}
    wsum = sum(weights.values())
    out = {m: q(total * w / wsum) for m, w in weights.items()}
    diff = total - sum(out.values())
    if diff:
        first = next(iter(out))
        out[first] = q(out[first] + diff)
    return out


def compute(trip):
    """{currency: {"balances": {member_id: Decimal}, "total": Decimal, "settlements": [(from, to, amount)]}}"""
    from .models import Expense

    bal = defaultdict(lambda: defaultdict(Decimal))
    spent = defaultdict(Decimal)
    expenses = Expense.objects.filter(trip=trip).prefetch_related("shares")
    for e in expenses:
        cur = e.currency
        bal[cur][e.paid_by_id] += e.amount
        for s in e.shares.all():
            bal[cur][s.member_id] -= s.amount
        if not e.is_settlement:
            spent[cur] += e.amount

    result = {}
    for cur, b in bal.items():
        b = {m: q(v) for m, v in b.items()}
        result[cur] = {"balances": b, "total": q(spent.get(cur, 0)), "settlements": settle(b)}
    for cur, tot in spent.items():
        result.setdefault(cur, {"balances": {}, "total": q(tot), "settlements": []})
    return result


def settle(balances):
    """Greedy: el que más debe le paga al que más tiene que cobrar. Minimiza la cantidad de pagos en la práctica."""
    debtors = sorted([[m, -v] for m, v in balances.items() if v < -CENT / 2], key=lambda x: -x[1])
    creditors = sorted([[m, v] for m, v in balances.items() if v > CENT / 2], key=lambda x: -x[1])
    out = []
    i = j = 0
    while i < len(debtors) and j < len(creditors):
        pay = min(debtors[i][1], creditors[j][1])
        if pay >= CENT:
            out.append((debtors[i][0], creditors[j][0], q(pay)))
        debtors[i][1] -= pay
        creditors[j][1] -= pay
        if debtors[i][1] < CENT:
            i += 1
        if creditors[j][1] < CENT:
            j += 1
    return out
