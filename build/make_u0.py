# 0단원 '수학 기초 체력 기르기' 문항 만들기와 계산 검증
# 사용법: python3 build/make_u0.py   → build/questions_u0.json (+ 검수용 엑셀은 make_u0_xlsx.py)
# 문항 하나 = 원래 문제와 유사 문제 A·B를 같은 틀(함수)에 수만 바꿔 넣어 만든다. 정답은 계산으로 구하고, 아래 check()에서 다시 검증한다.
import json, math, os, re
from fractions import Fraction as F
from decimal import Decimal as D

M = "−"  # 수학 기호 마이너스 (앱 키패드와 같다)


def _bat(s):
    """끝 글자를 읽었을 때 받침이 있는지 (숫자는 한자어로 읽는다: 일·삼·육·칠·팔·십에 받침)"""
    s = str(s).rstrip(" )")
    m = re.search(r"(\d+)/\d+$", s)          # 분수 a/b는 'b분의 a'로 읽어 분자로 끝난다
    if m:
        return m.group(1)[-1] in "013678"
    if s and s[-1].isdigit():
        return s[-1] in "013678"
    if s and "가" <= s[-1] <= "힣":
        return (ord(s[-1]) - 0xAC00) % 28 != 0
    return False   # %(퍼센트), 영문 단위 등


def _rieul(s):
    s = str(s).rstrip(" )")
    m = re.search(r"(\d+)/\d+$", s)
    d = m.group(1)[-1] if m else (s[-1] if s else "")
    if d.isdigit():
        return d in "178"
    return "가" <= d <= "힣" and (ord(d) - 0xAC00) % 28 == 8


def J(s, pair):
    """J('12', '을/를') → '12를'.  pair: 이/가, 은/는, 을/를, 과/와, 이에요/예요, 으로/로"""
    a, b = pair.split("/")
    if pair == "으로/로":
        return f"{s}{'로' if (not _bat(s) or _rieul(s)) else '으로'}"
    return f"{s}{a if _bat(s) else b}"


def fs(x):
    """분수/정수를 앱 표기로: 3/4, −2, 5"""
    x = F(x)
    s = (M if x < 0 else "")
    x = abs(x)
    return s + (str(x.numerator) if x.denominator == 1 else f"{x.numerator}/{x.denominator}")


def mixed(x):
    """대분수 표기: 2와 1/3"""
    x = F(x)
    w, r = divmod(x.numerator, x.denominator)
    if r == 0:
        return str(w)
    josa = "과" if w % 10 in (0, 1, 3, 6, 7, 8) else "와"   # 받침이 있으면 '과'
    return f"{w}{josa} {r}/{x.denominator}"


def ds(x):
    """소수 표기 (끝의 0 없음)"""
    s = format(D(x).normalize(), "f")
    return s


def sg(n):
    """부호를 붙인 정수: (+3), (−5)"""
    return f"(+{n})" if n > 0 else f"({M}{-n})"


ITEMS = []  # (stage, no, level, tag, builder, [params ×3])


def item(stage, no, level, tag, params):
    def deco(fn):
        ITEMS.append((stage, no, level, tag, fn, params))
        return fn
    return deco


# ════════════════ 1스테이지: 분수의 덧셈과 뺄셈 ════════════════
@item(1, 1, "하", "분모가 같은 분수의 덧셈", [(2, 3, 7), (1, 2, 5), (3, 4, 9)])
def _(a, b, n):
    v = F(a + b, n)
    return dict(q=f"{a}/{n} + {b}/{n} = ?", ans=fs(v), val=v,
                hint="분모가 같으면 같은 크기의 조각이에요. 조각의 수(분자)끼리만 더해 보세요.",
                sol=f"분모가 같으므로 분자끼리 더해요.\n{a}/{n} + {b}/{n} = ({a}+{b})/{n} = {a+b}/{n}\n분모끼리도 더한 {J(f'{a+b}/{2*n}', '은/는')} 틀린 답이에요.")


@item(1, 2, "하", "분모가 같은 분수의 뺄셈", [(5, 1, 8), (7, 3, 10), (5, 1, 6)])
def _(a, b, n):
    v = F(a - b, n)
    return dict(q=f"{a}/{n} − {b}/{n} = ?\n(기약분수로 답하세요)", ans=fs(v), val=v,
                hint="분자끼리 뺀 다음, 분모와 분자를 같은 수로 나눌 수 있는지 확인해 보세요.",
                sol=f"분자끼리 빼요: {a}/{n} − {b}/{n} = {a-b}/{n}\n분모와 분자를 최대공약수 {J(math.gcd(a-b, n), '으로/로')} 나누면 {J(fs(v), '이에요/예요')}.")


@item(1, 3, "하", "분모가 다른 분수의 덧셈", [(2, 3), (3, 4), (2, 5)])
def _(m, n):
    v = F(1, m) + F(1, n)
    L = m * n
    ch = [fs(v), f"2/{m+n}", f"2/{L}", f"1/{L}"]
    return dict(q=f"1/{m} + 1/{n} = ?", choices=ch, ans=fs(v), val=v,
                hint="크기가 다른 조각은 바로 더할 수 없어요. 두 분모의 공배수로 분모를 같게(통분) 만들어 보세요.",
                sol=f"분모를 {J(L, '으로/로')} 통분해요.\n1/{m} = {n}/{L},  1/{n} = {m}/{L}\n{n}/{L} + {m}/{L} = {n+m}/{L}\n분자끼리, 분모끼리 더한 {J(f'2/{m+n}', '은/는')} 틀린 답이에요.")


@item(1, 4, "하", "통분", [(2, 4), (3, 6), (5, 10)])
def _(m, n):
    a = 1 if m != 5 else 2
    v = F(a, m) + F(1, n)
    k = n // m
    return dict(q=f"{a}/{m} + 1/{n} = ?\n(기약분수로 답하세요)", ans=fs(v), val=v,
                hint=f"{J(n, '은/는')} {m}의 배수예요. {a}/{m}의 분모를 {J(n, '으로/로')} 바꾸어 보세요.",
                sol=f"{a}/{m} = {a*k}/{n} 이므로\n{a*k}/{n} + 1/{n} = {a*k+1}/{n}" + (f" = {fs(v)}" if F(a*k+1, n).denominator != n else ""))


@item(1, 5, "하", "분모가 다른 분수의 뺄셈", [(2, 3, 1, 2), (3, 4, 1, 3), (4, 5, 1, 2)])
def _(a, m, b, n):
    v = F(a, m) - F(b, n)
    L = m * n // math.gcd(m, n)
    return dict(q=f"{a}/{m} − {b}/{n} = ?", ans=fs(v), val=v,
                hint=f"먼저 두 분모 {J(m, '과/와')} {n}의 최소공배수로 통분해 보세요.",
                sol=f"{J(m, '과/와')} {n}의 최소공배수 {J(L, '으로/로')} 통분해요.\n{a}/{m} = {a*L//m}/{L},  {b}/{n} = {b*L//n}/{L}\n{a*L//m}/{L} − {b*L//n}/{L} = {a*L//m - b*L//n}/{L}")


@item(1, 6, "하", "공통분모", [(4, 6), (6, 9), (4, 10)])
def _(m, n):
    L = m * n // math.gcd(m, n)
    return dict(q=f"1/{m} + 1/{n}을 계산하려고 통분할 때, 공통분모가 될 수 있는 수 중 가장 작은 수는?", ans=str(L), val=F(L),
                hint=f"공통분모는 두 분모 {m}, {n}의 공배수예요. 그중 가장 작은 수를 찾아보세요.",
                sol=f"{m}의 배수: {', '.join(str(m*i) for i in range(1, L//m+1))}, …\n{n}의 배수: {', '.join(str(n*i) for i in range(1, L//n+1))}, …\n가장 작은 공배수(최소공배수)는 {J(L, '이에요/예요')}. {m*n}도 공통분모가 될 수 있지만 가장 작지는 않아요.")


@item(1, 7, "중", "자연수와 분수의 뺄셈", [(1, 3, 8), (1, 2, 5), (1, 2, 9)])
def _(w, a, n):
    v = w - F(a, n)
    return dict(q=f"{w} − {a}/{n} = ?", ans=fs(v), val=v,
                hint=f"자연수 {J(w, '을/를')} 분모가 {n}인 분수로 바꾸어 보세요. 1 = {J(f'{n}/{n}', '이에요/예요')}.",
                sol=f"{w} = {w*n}/{n}\n{w*n}/{n} − {a}/{n} = {w*n-a}/{n}")


@item(1, 8, "중", "대분수의 덧셈", [((3, 2), (7, 3)), ((9, 4), (5, 3)), ((4, 3), (3, 2))])
def _(x, y):
    x, y = F(*x), F(*y)
    v = x + y
    wx, wy = x.numerator // x.denominator, y.numerator // y.denominator
    fx, fy = x - wx, y - wy
    L = x.denominator * y.denominator // math.gcd(x.denominator, y.denominator)
    wrong_add = f"{wx+wy}{'과' if (wx+wy)%10 in (0,1,3,6,7,8) else '와'} {fx.numerator+fy.numerator}/{x.denominator+y.denominator}"
    wrong_nored = f"{wx+wy}{'과' if (wx+wy)%10 in (0,1,3,6,7,8) else '와'} {fx.numerator+fy.numerator}/{L}"
    ch = [mixed(v), wrong_add, wrong_nored, mixed(v + 1)]
    return dict(q=f"{mixed(x)} + {mixed(y)} = ?", choices=ch, ans=mixed(v), val=v,
                hint="자연수 부분끼리, 분수 부분끼리 더해요. 분수 부분은 통분이 먼저예요.",
                sol=f"자연수 부분: {wx} + {wy} = {wx+wy}\n분수 부분: {fs(fx)} + {fs(fy)} = {fs(fx*L)}/{L} + {fs(fy*L)}/{L} = {fs((fx+fy)*L)}/{L}\n그래서 {J(mixed(v), '이에요/예요')}.", choice_vals=None)


# ════════════════ 2스테이지: 분수의 곱셈과 나눗셈 ════════════════
@item(2, 1, "하", "분수와 자연수의 곱셈", [(2, 5, 3), (3, 7, 2), (2, 9, 4)])
def _(a, n, k):
    v = F(a, n) * k
    return dict(q=f"{a}/{n} × {k} = ?", ans=fs(v), val=v,
                hint=f"{a}/{n} × {J(k, '은/는')} {J(f'{a}/{n}', '을/를')} {k}번 더한 것과 같아요. 분모도 곱해야 할까요?",
                sol=f"분자에만 자연수를 곱해요.\n{a}/{n} × {k} = ({a}×{k})/{n} = {a*k}/{n}\n분모까지 곱한 {J(f'{a*k}/{n*k}', '은/는')} 틀린 답이에요.")


@item(2, 2, "하", "분수와 분수의 곱셈", [(2, 3, 4, 5), (3, 4, 1, 2), (1, 3, 2, 5)])
def _(a, b, c, d):
    v = F(a, b) * F(c, d)
    ch = [f"{a*c}/{b*d}", f"{a*d}/{b*c}", f"{a+c}/{b+d}", f"{a*c}/{b}"]
    return dict(q=f"{a}/{b} × {c}/{d} = ?", choices=ch, ans=f"{a*c}/{b*d}", val=v,
                hint="분수의 곱셈은 통분하지 않아요. 분자는 분자끼리, 분모는 분모끼리 곱해 보세요.",
                sol=f"분자끼리, 분모끼리 곱해요.\n{a}/{b} × {c}/{d} = ({a}×{c})/({b}×{d}) = {a*c}/{b*d}")


@item(2, 3, "하", "약분하여 곱하기", [(3, 4, 2, 9), (2, 5, 5, 8), (4, 9, 3, 10)])
def _(a, b, c, d):
    v = F(a, b) * F(c, d)
    return dict(q=f"{a}/{b} × {c}/{d} = ?\n(기약분수로 답하세요)", ans=fs(v), val=v,
                hint="곱하기 전에 분자와 분모에서 같은 수로 나눌 수 있는 것(약분)을 먼저 찾아보면 계산이 쉬워요.",
                sol=f"{a}/{b} × {c}/{d} = {a*c}/{b*d}\n분자와 분모를 {J(math.gcd(a*c, b*d), '으로/로')} 나누면 {J(fs(v), '이에요/예요')}.")


@item(2, 4, "하", "역수", [(3, 5), (4, 7), (2, 9)])
def _(a, b):
    v = F(b, a)
    ch = [f"{b}/{a}", f"{a}/{b}", f"{M}{a}/{b}", f"1/{b}"]
    return dict(q=f"{a}/{b}의 역수는?", choices=ch, ans=f"{b}/{a}", val=v,
                hint="역수는 곱해서 1이 되는 수예요.",
                sol=f"{a}/{b} × {b}/{a} = 1 이므로 {a}/{b}의 역수는 {J(f'{b}/{a}', '이에요/예요')}.\n분모와 분자를 바꾸면 돼요. 부호를 바꾸는 것(반대수)과는 달라요.")


@item(2, 5, "하", "분수의 나눗셈", [(3, 4, 1, 2), (5, 6, 1, 3), (5, 8, 1, 2)])
def _(a, b, c, d):
    v = F(a, b) / F(c, d)
    return dict(q=f"{a}/{b} ÷ {c}/{d} = ?", ans=fs(v), val=v,
                hint=f"나누는 수 {c}/{d}의 역수를 곱하는 계산으로 바꾸어 보세요.",
                sol=f"÷ {J(f'{c}/{d}', '은/는')} × {J(fs(F(d, c)), '과/와')} 같아요.\n{a}/{b} × {fs(F(d, c))} = {a*d}/{b*c} = {fs(v)}")


@item(2, 6, "하", "자연수를 분수로 나누기", [(3, 2), (2, 4), (4, 3)])
def _(w, n):
    v = w * n
    return dict(q=f"{w} ÷ 1/{n} = ?", ans=str(v), val=F(v),
                hint=f"{w} 안에 1/{n}이 몇 번 들어가는지 생각해 보세요. 1 안에는 1/{n}이 {n}번 들어가요.",
                sol=f"{w} ÷ 1/{n} = {w} × {n} = {v}\n1 안에 1/{n}이 {n}개 있으니 {w} 안에는 {v}개 있어요. 나누었는데 더 커져도 맞아요.")


@item(2, 7, "중", "분수의 나눗셈 방법", [(2, 3, 4, 5), (3, 4, 2, 5), (5, 6, 2, 3)])
def _(a, b, c, d):
    v = F(a, b) / F(c, d)
    opts = [(F(a, b), F(d, c)), (F(b, a), F(c, d)), (F(a, b), F(c, d)), (F(b, a), F(d, c))]
    ch = [f"{fs(x)} × {fs(y)} = {fs(x*y)}" for x, y in opts]
    return dict(q=f"{a}/{b} ÷ {c}/{d}를 바르게 계산한 것은?", choices=ch, ans=ch[0], val=v,
                choice_vals=[x * y for x, y in opts],
                hint="나눗셈을 곱셈으로 바꿀 때, 역수로 바꾸는 것은 앞의 수일까요, 나누는 수일까요?",
                sol=f"나누는 수 {c}/{d}만 역수 {d}/{c}로 바꾸어 곱해요.\n{a}/{b} ÷ {c}/{d} = {a}/{b} × {d}/{c} = {fs(v)}")


@item(2, 8, "중", "분수의 나눗셈 활용", [("물", "L", "한 컵에", "컵", 3, 4, 8), ("끈", "m", "한 도막을", "도막", 2, 3, 6), ("밀가루", "kg", "한 봉지에", "봉지", 4, 5, 10)])
def _(thing, unit, per, cnt, a, b, n):
    v = F(a, b) / F(1, n)
    verb = "자르면" if thing == "끈" else "나누어 담으면"
    uread = {"L": "리터", "m": "미터", "kg": "킬로그램"}[unit]
    q = (f"{thing} {a}/{b} {unit}{'을' if _bat(uread) else '를'} {per} 1/{n} {unit}씩 {verb} 모두 몇 {J(cnt, '이/가')} 되나요?" if thing != "끈"
         else f"끈 {a}/{b} m를 1/{n} m씩 자르면 모두 몇 도막이 되나요?")
    return dict(q=q, ans=str(v), val=v,
                hint=f"'전체 안에 1/{n}이 몇 번 들어가는가'를 묻고 있어요. 어떤 계산식이 될까요?",
                sol=f"{a}/{b} ÷ 1/{n} = {a}/{b} × {n} = {a*n}/{b} = {fs(v)}\n그래서 {J(fs(v) + cnt, '이에요/예요')}.")


# ════════════════ 3스테이지: 소수의 사칙연산 ════════════════
@item(3, 1, "하", "소수의 덧셈", [("0.7", "0.5"), ("0.8", "0.6"), ("0.9", "0.4")])
def _(a, b):
    v = D(a) + D(b)
    return dict(q=f"{a} + {b} = ?", ans=ds(v), val=F(v),
                hint="0.1이 몇 개인지 세어 보세요. 0.1이 10개면 1이에요.",
                sol=f"{J(a, '은/는')} 0.1이 {int(D(a)*10)}개, {J(b, '은/는')} 0.1이 {int(D(b)*10)}개예요.\n모두 0.1이 {int(v*10)}개이므로 {J(ds(v), '이에요/예요')}.\n0.{int(D(a)*10)+int(D(b)*10)}처럼 쓰면 안 돼요.")


@item(3, 2, "하", "자연수와 소수의 뺄셈", [("3", "1.4"), ("5", "2.3"), ("4", "0.6")])
def _(a, b):
    v = D(a) - D(b)
    return dict(q=f"{a} − {b} = ?", ans=ds(v), val=F(v),
                hint=f"{J(a, '을/를')} {a}.0으로 생각하고 소수점끼리 맞추어 세로로 계산해 보세요.",
                sol=f"{a}.0 − {b}\n소수점을 맞추어 빼면 {J(ds(v), '이에요/예요')}.")


@item(3, 3, "하", "소수점 맞추어 더하기", [("2.5", "0.35"), ("1.4", "0.25"), ("3.6", "0.12")])
def _(a, b):
    v = D(a) + D(b)
    ia, ib = int(a.replace(".", "")), int(b.replace(".", ""))
    s = ia + ib
    tail = int(a[-1]) + ib   # 끝자리끼리 맞춘 실수
    ch = [ds(v), "0." + str(s).zfill(2), f"{s / 10:.1f}", ds(D(a.split(".")[0]) + D(tail) / 100)]
    return dict(q=f"{a} + {b} = ?", choices=ch, ans=ds(v), val=F(v),
                hint="소수의 덧셈은 끝자리가 아니라 소수점을 맞추어 같은 자리끼리 더해요.",
                sol=f"  {a}0\n+ {b}\n소수점을 맞추면 {a} = {a}0 이에요.\n{a}0 + {b} = {ds(v)}")


@item(3, 4, "하", "소수의 곱셈(소수점 위치)", [("0.3", "0.2"), ("0.4", "0.2"), ("0.3", "0.3")])
def _(a, b):
    v = D(a) * D(b)
    p = int(D(a) * 10) * int(D(b) * 10)
    return dict(q=f"{a} × {b} = ?", ans=ds(v), val=F(v),
                hint="소수점을 빼고 자연수처럼 곱한 다음, 두 수의 소수점 아래 자릿수를 더한 만큼 소수점을 왼쪽으로 옮겨 보세요.",
                sol=f"{int(D(a)*10)} × {int(D(b)*10)} = {p}\n{J(a, '과/와')} {J(b, '은/는')} 소수점 아래 한 자리씩, 모두 두 자리예요.\n그래서 {J(p, '을/를')} 0.01배 한 {J(ds(v), '이에요/예요')}. (0.1 × 0.1 = 0.01)")


@item(3, 5, "하", "소수와 자연수의 곱셈", [("1.2", 3), ("2.4", 2), ("1.3", 3)])
def _(a, k):
    v = D(a) * k
    return dict(q=f"{a} × {k} = ?", ans=ds(v), val=F(v),
                hint=f"{a} × {J(k, '은/는')} {J(a, '을/를')} {k}번 더한 것이에요.",
                sol=f"{int(D(a)*10)} × {k} = {int(D(a)*10)*k}\n{J(a, '은/는')} 소수점 아래 한 자리이므로 답도 한 자리: {ds(v)}")


@item(3, 6, "하", "소수의 자릿값", [("4.37", "3"), ("5.82", "8"), ("7.51", "5")])
def _(num, d):
    v = D("0." + d)
    ch = ["0." + d, d, "0.0" + d, d + "0"]
    return dict(q=f"{num}에서 숫자 {J(d, '이/가')} 나타내는 값은?",
                choices=ch, ans="0." + d, val=F(v), choice_vals=[F(D(c)) for c in ch],
                hint="소수점 바로 오른쪽 자리는 소수 첫째 자리(0.1의 자리)예요.",
                sol=f"{num} = {num[0]} + 0.{d} + 0.0{num[-1]}\n숫자 {J(d, '은/는')} 소수 첫째 자리에 있으므로 {J('0.' + d, '을/를')} 나타내요.")


@item(3, 7, "중", "소수의 나눗셈", [("4.8", "0.6"), ("3.6", "0.4"), ("5.6", "0.8")])
def _(a, b):
    v = D(a) / D(b)
    return dict(q=f"{a} ÷ {b} = ?", ans=ds(v), val=F(v),
                hint="나누어지는 수와 나누는 수에 똑같이 10을 곱해도 몫은 같아요.",
                sol=f"{a} ÷ {b} = {int(D(a)*10)} ÷ {int(D(b)*10)} = {ds(v)}\n두 수의 소수점을 똑같이 오른쪽으로 한 칸씩 옮겼어요.")


@item(3, 8, "중", "소수의 나눗셈(소수점 옮기기)", [("1.5", "0.03"), ("2.4", "0.06"), ("1.8", "0.09")])
def _(a, b):
    v = D(a) / D(b)
    ch = [ds(v), ds(v / 10), ds(v / 100), ds(v * 10)]
    return dict(q=f"{a} ÷ {b}의 몫은?", choices=ch, ans=ds(v), val=F(v), choice_vals=[F(D(c)) for c in ch],
                hint="나누는 수가 자연수가 되도록 두 수의 소수점을 똑같이 옮겨 보세요. 몇 칸 옮겨야 할까요?",
                sol=f"{J(b, '을/를')} 자연수로 만들려면 소수점을 두 칸 옮겨요(100배).\n{a}도 100배: {ds(D(a)*100)}\n{ds(D(a)*100)} ÷ {int(D(b)*100)} = {ds(v)}")


# ════════════════ 4스테이지: 약수와 배수 ════════════════
def divisors(n):
    return [d for d in range(1, n + 1) if n % d == 0]


@item(4, 1, "하", "약수", [(12,), (16,), (21,)])
def _(n):
    ds_ = divisors(n)
    pairs = [(d, n // d) for d in ds_ if d * d <= n]
    return dict(q=f"{n}의 약수는 모두 몇 개인가요?", ans=str(len(ds_)), val=F(len(ds_)),
                hint=f"{J(n, '을/를')} 나누어떨어지게 하는 수예요. 곱해서 {J(n, '이/가')} 되는 두 수를 짝지어 찾아보세요.",
                sol=f"{', '.join(f'{a}×{b}' for a, b in pairs)}\n{n}의 약수: {', '.join(map(str, ds_))}\n모두 {len(ds_)}개예요. 1과 {n} 자신도 약수예요.")


@item(4, 2, "하", "배수", [(8, 20, [16, 24, 40]), (6, 15, [12, 18, 30]), (9, 24, [18, 27, 36])])
def _(k, bad, goods):
    ch = [str(bad)] + [str(g) for g in goods]
    return dict(q=f"다음 중 {k}의 배수가 아닌 것은?", choices=ch, ans=str(bad), val=None,
                check=lambda: bad % k != 0 and all(g % k == 0 for g in goods),
                hint=f"{k}의 배수는 {k}에 1, 2, 3, …을 곱한 수예요. {J(k, '으로/로')} 나누어떨어지는지 확인해 보세요.",
                sol=f"{', '.join(f'{g} = {k}×{g//k}' for g in goods)}\n{bad} ÷ {J(k, '은/는')} 나누어떨어지지 않으므로 {J(bad, '은/는')} {k}의 배수가 아니에요.")


@item(4, 3, "하", "약수와 배수의 성질", [0, 1, 2])
def _(i):
    sets = [
        ("1은 모든 자연수의 약수이다.", ["어떤 자연수의 배수는 그 수보다 항상 크다.", "9의 약수는 1, 3, 6, 9이다.", "어떤 자연수의 약수는 그 수보다 항상 작다."],
         "자연수의 배수에는 자기 자신도 있어요(5×1=5). 9의 약수는 1, 3, 9예요. 자연수의 약수에는 자기 자신도 있어요."),
        ("모든 자연수는 자기 자신의 약수이면서 배수이다.", ["15의 약수는 1, 3, 5이다.", "어떤 자연수의 약수의 개수는 무수히 많다.", "2의 배수는 모두 4의 배수이다."],
         "15의 약수는 1, 3, 5, 15예요. 약수의 개수는 정해져 있어요. 6은 2의 배수지만 4의 배수가 아니에요."),
        ("어떤 자연수의 배수는 무수히 많다.", ["7의 배수는 7, 14, 21, 28뿐이다.", "10의 약수는 1, 2, 5이다.", "1의 약수는 없다."],
         "7의 배수는 끝없이 이어져요. 10의 약수는 1, 2, 5, 10이에요. 1의 약수는 1이에요."),
    ]
    good, bads, why = sets[i]
    return dict(q="다음 중 옳은 것은?", choices=[good] + bads, ans=good, val=None,
                hint="자기 자신도 약수이자 배수인지, 약수와 배수의 개수는 어떤지 하나씩 따져 보세요.",
                sol=f"옳은 것: {good}\n{why}")


@item(4, 4, "하", "공약수", [(12, 18), (12, 20), (14, 21)])
def _(a, b):
    c = [d for d in divisors(a) if b % d == 0]
    return dict(q=f"{J(a, '과/와')} {b}의 공약수는 모두 몇 개인가요?",
                ans=str(len(c)), val=F(len(c)),
                hint="두 수의 약수를 각각 모두 쓴 다음, 두 곳에 모두 있는 수를 찾아보세요.",
                sol=f"{a}의 약수: {', '.join(map(str, divisors(a)))}\n{b}의 약수: {', '.join(map(str, divisors(b)))}\n공약수: {', '.join(map(str, c))} → {len(c)}개")


@item(4, 5, "하", "최대공약수", [(8, 12), (10, 15), (9, 12)])
def _(a, b):
    g = math.gcd(a, b)
    c = [d for d in divisors(a) if b % d == 0]
    return dict(q=f"{J(a, '과/와')} {b}의 최대공약수는?",
                ans=str(g), val=F(g),
                hint="공약수 중에서 가장 큰 수예요. 두 수를 모두 나누어떨어지게 하는 가장 큰 수를 찾아보세요.",
                sol=f"공약수: {', '.join(map(str, c))}\n이 중 가장 큰 수 {J(g, '이/가')} 최대공약수예요.")


@item(4, 6, "하", "최소공배수", [(4, 6), (6, 9), (4, 10)])
def _(a, b):
    L = a * b // math.gcd(a, b)
    return dict(q=f"{J(a, '과/와')} {b}의 최소공배수는?",
                ans=str(L), val=F(L),
                hint="한 수의 배수를 차례로 쓰면서 다른 수로도 나누어떨어지는 첫 번째 수를 찾아보세요.",
                sol=f"{a}의 배수: {', '.join(str(a*i) for i in range(1, L//a+1))}, …\n{b}의 배수: {', '.join(str(b*i) for i in range(1, L//b+1))}, …\n처음 겹치는 {J(L, '이/가')} 최소공배수예요." + (f" 두 수의 곱 {J(a*b, '은/는')} 최소공배수가 아니에요." if a*b != L else ""))


@item(4, 7, "중", "최소공배수의 활용", [(6, 8), (4, 10), (9, 12)])
def _(a, b):
    L = a * b // math.gcd(a, b)
    return dict(q=f"버스 ㉮는 {a}분마다, 버스 ㉯는 {b}분마다 출발합니다. 오전 9시에 두 버스가 동시에 출발했다면, 그다음에 처음으로 동시에 출발하는 것은 몇 분 후인가요?",
                ans=str(L), val=F(L),
                hint=f"동시에 출발하는 때는 {a}의 배수이면서 {b}의 배수인 때예요. 그중 처음은?",
                sol=f"{J(a, '과/와')} {b}의 공배수일 때 동시에 출발해요.\n처음으로 동시에 출발하는 것은 최소공배수인 {L}분 후예요.")


@item(4, 8, "중", "최대공약수의 활용", [("사탕", 24, "초콜릿", 36), ("연필", 18, "지우개", 27), ("사과", 20, "배", 30)])
def _(x, a, y, b):
    g = math.gcd(a, b)
    return dict(q=f"{x} {a}개와 {y} {b}개를 최대한 많은 학생에게 남김없이 똑같이 나누어 주려고 합니다. 몇 명에게 나누어 줄 수 있나요?",
                ans=str(g), val=F(g),
                hint=f"학생 수로 {a}도 {b}도 나누어떨어져야 해요. 그런 수 중 가장 큰 수는?",
                sol=f"학생 수는 {J(a, '과/와')} {b}의 공약수여야 해요.\n가장 많은 학생 수는 최대공약수인 {g}명이에요.\n(한 명이 {x} {a//g}개, {y} {b//g}개씩 받아요.)")


# ════════════════ 5스테이지: 양수와 음수의 부호 및 연산 ════════════════
@item(5, 1, "하", "음수", [(["−2", "+3", "0", "0.5"]), (["−1/2", "+1", "0", "3.5"]), (["−4", "+4", "0", "2.5"])])
def _(ch):
    ch = list(ch)
    return dict(q="다음 중 0보다 작은 수는?", choices=ch, ans=ch[0], val=None,
                check=lambda: sum(1 for c in ch if F(c.replace("−", "-").replace("+", "")) < 0) == 1,
                hint="수직선에서 0보다 왼쪽에 있는 수, 부호 −가 붙은 수를 찾아보세요. 0은 양수도 음수도 아니에요.",
                sol=f"0보다 작은 수(음수)에는 −를 붙여요.\n{J(ch[0], '이/가')} 0보다 작아요. 0은 양수도 음수도 아니에요.")


@item(5, 2, "하", "수의 대소 비교", [(-5, -2, 0, 1), (-7, -3, 0, 2), (-6, -1, 0, 4)])
def _(a, b, c, d):
    ch = [fs(a), fs(b), fs(c), "+" + str(d)]
    return dict(q="다음 중 가장 작은 수는?", choices=ch, ans=fs(a), val=F(a), choice_vals=[F(a), F(b), F(c), F(d)],
                hint="수직선에서 왼쪽에 있을수록 작은 수예요. 음수는 0에서 멀리 떨어질수록 작아요.",
                sol=f"수직선에 나타내면 {fs(a)}, {fs(b)}, 0, +{d} 순서로 왼쪽부터 있어요.\n{J(fs(a), '이/가')} 가장 왼쪽이므로 가장 작아요. ({J(fs(b), '이/가')} {fs(a)}보다 커요.)")


@item(5, 3, "하", "부호가 다른 수의 덧셈", [(3, -5), (4, -7), (2, -7)])
def _(a, b):
    v = a + b
    return dict(q=f"{sg(a)} + {sg(b)} = ?", ans=fs(v), val=F(v),
                hint=f"수직선에서 0에서 시작해 오른쪽으로 {a}칸, 왼쪽으로 {-b}칸 가 보세요.",
                sol=f"오른쪽으로 {a}칸, 왼쪽으로 {-b}칸 가면 0에서 왼쪽으로 {-v}칸인 곳이에요.\n{sg(a)} + {sg(b)} = {fs(v)}\n(절댓값이 큰 수의 부호 −, 크기는 {-b} − {a} = {-v})")


@item(5, 4, "하", "음수끼리의 덧셈", [(-4, -3), (-1, -5), (-3, -5)])
def _(a, b):
    v = a + b
    return dict(q=f"{sg(a)} + {sg(b)} = ?", ans=fs(v), val=F(v),
                hint="왼쪽으로 가고, 또 왼쪽으로 가요. 수직선에서 어디에 도착할까요?",
                sol=f"부호가 같은 두 수의 합은 절댓값의 합에 공통 부호를 붙여요.\n{-a} + {-b} = {-v} 이므로 {fs(v)}")


@item(5, 5, "하", "양수의 뺄셈(결과가 음수)", [(2, 5), (3, 7), (1, 6)])
def _(a, b):
    v = a - b
    return dict(q=f"{sg(a)} − {sg(b)} = ?", ans=fs(v), val=F(v),
                hint=f"{a}에서 {b}만큼 왼쪽으로 가 보세요. 0을 지나 더 갈 수 있어요.",
                sol=f"{a}에서 왼쪽으로 {b}칸 가면 {fs(v)}에 도착해요.\n{sg(a)} − {sg(b)} = {fs(v)}\n작은 수에서 큰 수를 빼면 음수가 돼요.")


@item(5, 6, "하", "부호가 다른 수의 곱셈", [(-3, 4), (5, -2), (-6, 3)])
def _(a, b):
    v = a * b
    return dict(q=f"{sg(a)} × {sg(b)} = ?", ans=fs(v), val=F(v),
                hint="먼저 절댓값끼리 곱하고, 부호가 다른 두 수의 곱의 부호를 정해 보세요.",
                sol=f"절댓값의 곱: {abs(a)} × {abs(b)} = {abs(v)}\n부호가 다른 두 수의 곱은 음수예요.\n그래서 {fs(v)}")


@item(5, 7, "중", "음수를 빼기", [(3, -4), (4, -2), (1, -7)])
def _(a, b):
    v = a - b
    return dict(q=f"{sg(a)} − {sg(b)} = ?", ans=fs(v), val=F(v),
                hint="어떤 수를 빼는 것은 그 수의 부호를 바꾸어 더하는 것과 같아요.",
                sol=f"{sg(a)} − {sg(b)} = {sg(a)} + {sg(-b)} = {fs(v)}\n음수를 빼면 오히려 커져요.")


@item(5, 8, "중", "음수끼리의 곱셈과 나눗셈", [("×", -2, -5), ("×", -3, -4), ("÷", -12, -3)])
def _(op, a, b):
    v = F(a * b) if op == "×" else F(a, b)
    ch = [fs(v), fs(-v), fs(a + b), fs(a - b) if op == "÷" else fs(-(a + b))]
    return dict(q=f"{sg(a)} {op} {sg(b)} = ?", choices=ch, ans=fs(v), val=v, choice_vals=[F(c.replace("−", "-")) for c in ch],
                hint="부호가 같은 두 수의 곱(몫)의 부호는 무엇인지 생각해 보세요. 덧셈과 규칙이 달라요.",
                sol=f"절댓값끼리 {'곱하면' if op == '×' else '나누면'} {abs(v)}\n부호가 같은 두 수의 {'곱' if op == '×' else '몫'}은 양수예요.\n그래서 {J(fs(v), '이에요/예요')}. ({J(fs(a+b), '은/는')} 두 수를 더한 값이에요.)")


# ════════════════ 6스테이지: 괄호와 혼합계산의 연산 순서 ════════════════
def ev(expr):
    return F(eval(expr.replace("×", "*").replace("÷", "/").replace("−", "-")))


@item(6, 1, "하", "곱셈 먼저", [(3, 4, 2), (5, 3, 4), (2, 6, 3)])
def _(a, b, c):
    e = f"{a} + {b} × {c}"
    v = ev(e)
    return dict(q=f"{e} = ?", ans=fs(v), val=v,
                hint="덧셈과 곱셈이 섞여 있으면 어느 것부터 계산하나요? 앞에서부터가 아니에요.",
                sol=f"곱셈을 먼저 해요: {b} × {c} = {b*c}\n{a} + {b*c} = {fs(v)}\n앞에서부터 계산한 {J((a+b)*c, '은/는')} 틀린 답이에요.")


@item(6, 2, "하", "괄호 먼저", [(3, 4, 2), (5, 3, 2), (2, 6, 3)])
def _(a, b, c):
    e = f"({a} + {b}) × {c}"
    v = ev(e)
    return dict(q=f"{e} = ?", ans=fs(v), val=v,
                hint="괄호가 있으면 괄호 안을 가장 먼저 계산해요.",
                sol=f"괄호 안 먼저: {a} + {b} = {a+b}\n{a+b} × {c} = {fs(v)}")


@item(6, 3, "하", "나눗셈 먼저", [(12, 6, 3), (15, 8, 2), (20, 12, 4)])
def _(a, b, c):
    e = f"{a} − {b} ÷ {c}"
    v = ev(e)
    return dict(q=f"{e} = ?", ans=fs(v), val=v,
                hint="뺄셈과 나눗셈 중 무엇을 먼저 계산해야 할까요?",
                sol=f"나눗셈 먼저: {b} ÷ {c} = {b//c}\n{a} − {b//c} = {fs(v)}")


@item(6, 4, "하", "곱셈과 나눗셈은 앞에서부터", [(12, 2, 3), (16, 4, 2), (18, 3, 2)])
def _(a, b, c):
    e = f"{a} ÷ {b} × {c}"
    v = ev(e)
    return dict(q=f"{e} = ?", ans=fs(v), val=v,
                hint="곱셈과 나눗셈만 있으면 곱셈을 먼저 하는 게 아니라, 앞에서부터 차례로 계산해요.",
                sol=f"앞에서부터: {a} ÷ {b} = {a//b}\n{a//b} × {c} = {fs(v)}\n{b} × {J(c, '을/를')} 먼저 계산한 {J(fs(F(a, b*c)), '은/는')} 틀린 답이에요.")


@item(6, 5, "하", "연산 순서 찾기", [("20 − 4 × (2 + 3)", ["2 + 3", "20 − 4", "4 × 2", "20 − 4 × 2"]),
                                  ("18 ÷ (5 − 2) + 4", ["5 − 2", "18 ÷ 5", "2 + 4", "18 ÷ 5 − 2"]),
                                  ("3 × (6 − 1) + 7", ["6 − 1", "3 × 6", "1 + 7", "3 × 6 − 1"])])
def _(e, ch):
    return dict(q=f"{e}\n위 식에서 가장 먼저 계산해야 하는 것은?", choices=ch, ans=ch[0], val=None,
                hint="계산 순서: 괄호 안 → 곱셈·나눗셈 → 덧셈·뺄셈",
                sol=f"괄호가 있으므로 괄호 안의 {J(ch[0], '을/를')} 가장 먼저 계산해요.")


@item(6, 6, "하", "덧셈과 뺄셈은 앞에서부터", [(10, 2, 3), (15, 5, 2), (9, 4, 1)])
def _(a, b, c):
    e = f"{a} − {b} + {c}"
    v = ev(e)
    return dict(q=f"{e} = ?", ans=fs(v), val=v,
                hint="덧셈과 뺄셈만 있으면 앞에서부터 차례로 계산해요. 덧셈이 먼저가 아니에요.",
                sol=f"앞에서부터: {a} − {b} = {a-b}\n{a-b} + {c} = {fs(v)}\n{b} + {J(c, '을/를')} 먼저 계산한 {J(a-b-c, '은/는')} 틀린 답이에요.")


@item(6, 7, "중", "괄호가 있는 혼합계산", [("20 − 4 × (2 + 3)",), ("18 ÷ (5 − 2) + 4",), ("3 × (6 − 1) + 7",)])
def _(e):
    v = ev(e)
    steps = {"20 − 4 × (2 + 3)": "① 2 + 3 = 5\n② 4 × 5 = 20\n③ 20 − 20 = 0",
             "18 ÷ (5 − 2) + 4": "① 5 − 2 = 3\n② 18 ÷ 3 = 6\n③ 6 + 4 = 10",
             "3 × (6 − 1) + 7": "① 6 − 1 = 5\n② 3 × 5 = 15\n③ 15 + 7 = 22"}[e]
    return dict(q=f"{e} = ?", ans=fs(v), val=v,
                hint="괄호 안 → 곱셈·나눗셈 → 덧셈·뺄셈 순서로 한 단계씩 계산해 보세요.",
                sol=steps, check=lambda: steps.strip().split("= ")[-1] == fs(v))


@item(6, 8, "중", "혼합계산의 순서", [(6, 6, 3, 2), (8, 8, 4, 2), (9, 12, 3, 2)])
def _(a, b, c, d):
    e = f"{a} + {b} ÷ {c} × {d}"
    v = ev(e)
    w1 = F(a + b, c) * d          # 덧셈을 먼저
    w2 = a + F(b, c * d)          # 곱셈을 먼저
    w3 = F(a + b, c * d)          # 앞에서부터 덧셈 + 곱셈 먼저
    ch = [fs(v), fs(w1), fs(w2), ds(D(w3.numerator) / D(w3.denominator))]
    return dict(q=f"{e} = ?", choices=ch, ans=fs(v), val=v, choice_vals=[v, w1, w2, w3],
                hint="덧셈보다 곱셈·나눗셈이 먼저이고, 곱셈과 나눗셈끼리는 앞에서부터예요.",
                sol=f"① {b} ÷ {c} = {b//c}\n② {b//c} × {d} = {b//c*d}\n③ {a} + {b//c*d} = {fs(v)}")


# ════════════════ 7스테이지: 비, 비율, 백분율 ════════════════
@item(7, 1, "하", "기준량", [(4, 5), (7, 3), (2, 9)])
def _(a, b):
    ch = [str(b), str(a), str(a + b), str(abs(a - b))]
    return dict(q=f"비 {a} : {b}에서 기준량은?", choices=ch, ans=str(b), val=F(b), choice_vals=[F(c) for c in ch],
                hint="비 ㉮ : ㉯는 '㉯를 기준으로 ㉮를 비교'한 것이에요. 기준이 되는 수는 어느 쪽일까요?",
                sol=f"{a} : {J(b, '은/는')} '{b}에 대한 {a}의 비'예요.\n기준량은 {b}, 비교하는 양은 {J(a, '이에요/예요')}.")


@item(7, 2, "하", "비율(분수)", [(3, 4), (2, 5), (5, 8)])
def _(a, b):
    v = F(a, b)
    return dict(q=f"비 {a} : {J(b, '을/를')} 비율(분수)로 나타내면?", ans=fs(v), val=v,
                hint="비율 = (비교하는 양) ÷ (기준량)이에요. 어느 수가 분모가 될까요?",
                sol=f"비율 = 비교하는 양 ÷ 기준량 = {a} ÷ {b} = {a}/{b}\n분모와 분자를 바꾼 {J(f'{b}/{a}', '은/는')} 틀린 답이에요.")


@item(7, 3, "하", "비율을 백분율로", [("0.35",), ("0.6",), ("0.07",)])
def _(r):
    v = D(r) * 100
    return dict(q=f"비율 {J(r, '을/를')} 백분율로 나타내면 몇 %인가요?\n(수만 입력하세요)", ans=ds(v), val=F(v),
                hint="백분율은 기준량을 100으로 볼 때의 비율이에요. 비율에 얼마를 곱하면 될까요?",
                sol=f"{r} × 100 = {ds(v)} 이므로 {ds(v)}%예요.")


@item(7, 4, "하", "백분율을 소수로", [("40",), ("25",), ("8",)])
def _(p):
    v = D(p) / 100
    return dict(q=f"{p}%를 소수로 나타내면?", ans=ds(v), val=F(v),
                hint="%는 100에 대한 비율이에요. 100으로 나누어 보세요.",
                sol=f"{p}% = {p}/100 = {ds(v)}")


@item(7, 5, "하", "비율의 크기 비교", [(["3/5", "0.5", "45%", "2 : 5"]), (["0.7", "3/5", "65%", "1 : 2"]), (["4/5", "0.75", "70%", "3 : 5"])])
def _(ch):
    ch = list(ch)

    def val(c):
        if c.endswith("%"):
            return F(c[:-1]) / 100
        if ":" in c:
            a, b = c.split(":")
            return F(int(a), int(b))
        return F(c)
    vals = [val(c) for c in ch]
    return dict(q="다음 중 비율이 가장 큰 것은?", choices=ch, ans=ch[0], val=vals[0], choice_vals=vals,
                check=lambda: max(vals) == vals[0] and vals.count(vals[0]) == 1,
                hint="모두 같은 모양(예: 소수)으로 바꾸어 비교해 보세요.",
                sol="소수로 바꾸면\n" + ",  ".join(f"{c} → {ds(D(v.numerator)/D(v.denominator))}" for c, v in zip(ch, vals)) + f"\n가장 큰 것은 {J(ch[0], '이에요/예요')}.")


@item(7, 6, "하", "백분율 구하기", [(20, 5, "안경을 쓴 학생"), (25, 10, "운동부 학생"), (50, 15, "자전거로 오는 학생")])
def _(n, k, who):
    v = F(k * 100, n)
    return dict(q=f"학생 {n}명 중 {who}이 {k}명입니다. {who}은 전체의 몇 %인가요?\n(수만 입력하세요)", ans=fs(v), val=v,
                hint="기준량(전체)과 비교하는 양을 찾아 비율을 구한 뒤 100을 곱해 보세요.",
                sol=f"비율 = {k} ÷ {n} = {fs(F(k, n))}\n{fs(F(k, n))} × 100 = {fs(v)} → {fs(v)}%")


@item(7, 7, "중", "비교하는 양 구하기", [(200, 15), (300, 20), (400, 5)])
def _(n, p):
    v = F(n * p, 100)
    return dict(q=f"{n}의 {p}%는 얼마인가요?", ans=fs(v), val=v,
                hint=f"{p}%를 분수나 소수로 바꾼 다음 기준량 {n}에 곱해 보세요.",
                sol=f"{p}% = {p}/100\n{n} × {p}/100 = {fs(v)}")


@item(7, 8, "중", "할인 가격", [(5000, 20), (8000, 25), (6000, 10)])
def _(price, p):
    v = F(price * (100 - p), 100)
    return dict(q=f"정가가 {price}원인 물건을 {p}% 할인하여 팔 때, 판매 가격은 몇 원인가요?\n(수만 입력하세요)", ans=fs(v), val=v,
                hint="할인 금액을 먼저 구해 정가에서 빼거나, 정가의 (100 − 할인율)%를 구해 보세요.",
                sol=f"할인 금액: {price} × {p}/100 = {price*p//100}원\n판매 가격: {price} − {price*p//100} = {fs(v)}원")


# ════════════════ 만들기와 검증 ════════════════
def parse_num(s):
    """앱 채점(parseNumber)과 같은 규칙"""
    s = s.replace("−", "-").replace(" ", "")
    if s.startswith("+"):
        s = s[1:]
    m = re.fullmatch(r"(-?)(\d+)/(\d+)", s)
    if m:
        return F(int(m[2]), int(m[3])) * (-1 if m[1] else 1), math.gcd(int(m[2]), int(m[3])) == 1 and int(m[3]) != 1
    m = re.fullmatch(r"(-?)(\d+)(?:\.(\d+))?", s)
    if m:
        return F(D(s)), True
    return None, False


def build():
    out, report = [], []
    levels = {}
    for stage, no, level, tag, fn, params in ITEMS:
        for suffix, p in zip(["", "A", "B"], params):
            p = p if isinstance(p, tuple) else (p,)
            d = fn(*p)
            code = f"S{stage}-{no:02d}{suffix}"
            choices = d.get("choices") or []
            grade = "" if choices else "수"
            # ── 검증 ──
            if choices:
                assert d["ans"] in choices, code
                assert len(choices) == 4 and len(set(choices)) == 4, (code, choices)
                cv = d.get("choice_vals")
                if cv is None and d.get("val") is not None and all(parse_num(c)[0] is not None for c in choices):
                    cv = [parse_num(c)[0] for c in choices]
                if cv is not None and d.get("val") is not None:
                    hits = [c for c, v in zip(choices, cv) if v == d["val"]]
                    assert hits == [d["ans"]], (code, choices, cv, d["val"])
                    # 같은 값이 다른 표기로 겹치는 보기 없음
                    assert len(set(cv)) == 4, (code, cv)
            else:
                v, reduced = parse_num(d["ans"])
                assert v is not None and v == d["val"], (code, d["ans"], d["val"])
                assert reduced, (code, "기약분수가 아님", d["ans"])
            if "check" in d:
                assert d["check"](), code
            if level == "중":
                levels.setdefault(stage, 0)
            for key in ("q", "hint", "sol"):
                assert d[key] and "None" not in d[key], (code, key)
            out.append([code, level, tag, d["q"], choices, d["ans"], grade, d["hint"], d["sol"]])
    # 구성 점검
    assert len(out) == 168, len(out)
    lv = [r[1] for r in out]
    assert lv.count("하") == 126 and lv.count("중") == 42, (lv.count("하"), lv.count("중"))
    for st in range(1, 8):
        rows = [r for r in out if r[0].startswith(f"S{st}-")]
        assert len(rows) == 24
    return out


if __name__ == "__main__":
    data = build()
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(here, "questions_u0.json")
    with open(path, "w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in data) + "\n]\n")
    mc = sum(1 for r in data if r[4])
    print(f"0단원 {len(data)}문항 (하 {sum(r[1]=='하' for r in data)}, 중 {sum(r[1]=='중' for r in data)}, 객관식 {mc}, 단답형 {len(data)-mc}) → {path}")
