"""Run one user-requested check in its own process. No examples are copied into a draft."""

from __future__ import annotations

import ast
import contextlib
import io
import json
import math
import sys
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from course import SAMPLES, TASKS, TRAIN, VALIDATION, records


class Retry(Exception):
    pass


class Capture(io.StringIO):
    def write(self, text):
        if self.tell() < 3500:
            super().write(text[:3500 - self.tell()])
        return len(text)


def brief(value):
    return str(value)[:160]


def answer(value):
    if value is None:
        raise Retry("函数还没有交回答案。print 只把内容显示出来，记得用 return 返回结果。")
    return value


def near(value, expected, case, tolerance=1e-5):
    answer(value)
    if isinstance(value, (str, bool, complex)):
        raise Retry(f"{case}。请返回数字，当前是 {type(value).__name__}。")
    try:
        ok = math.isclose(float(value), expected, abs_tol=tolerance, rel_tol=tolerance)
    except (TypeError, ValueError, OverflowError):
        ok = False
    if not ok:
        raise Retry(f"{case}。期望约为 {expected:.6g}，实际返回 {brief(value)}。")


def inspect_fn(i, source):
    t = TASKS[i]
    tree = ast.parse(source, filename=t["file"])
    # Only definitions, imports and comments belong at the top of an exercise.
    for node in tree.body:
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            names = [node.module or ""] if isinstance(node, ast.ImportFrom) else [a.name for a in node.names]
            if any(name.partition(".")[0] not in ("math", "statistics", "torch", "numpy", "random", "typing")
                   for name in names):
                raise Retry(f"第 {node.lineno} 行的导入超出了练习范围。可用 math、statistics、random、typing、numpy 和 torch。")
        elif isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant):
            continue
        elif not isinstance(node, (ast.FunctionDef, ast.Assign, ast.AnnAssign)):
            raise Retry(f"第 {node.lineno} 行请放进函数里。检查器会自动传入样例并调用函数。")
    body = next((n.body for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == t["name"]), [])
    if not body:
        raise Retry(f"请保留题目给出的函数名 {t['name']}，把计算写在函数内部。")
    if len(body) == 1 and (isinstance(body[0], ast.Pass) or
                           (isinstance(body[0], ast.Return) and (
                               body[0].value is None or isinstance(body[0].value, ast.Constant)
                               and body[0].value.value is None))):
        raise Retry(f"第 {body[0].lineno} 行还留着空位。先试一个你自己的写法，再运行检查。")
    namespace = {"__name__": "practice"}
    exec(compile(tree, t["file"], "exec"), namespace)
    return namespace[t["name"]]


CASES = {
    0: [((90,), 1.5), ((0,), 0), ((180,), 3), ((15,), .25)],
    1: [(([1, 3], 2), 1), (([2, 5, 8], 4), 7), (([3], 5), 4), (([-1, 0, 2, 2], .5), 1.75)],
    2: [(([0, 1, 1], [1, 0, 1], 1), .5), (([1, 0, 1, 0, 0], [0, 1, 1, 0, 1], 0), 2/3),
        (([1, 1, 0], [0, 0, 1], 1), 0)],
    4: [((3, 2, -1), 5), ((0, -3, 4.2), 4.2), ((-2, -.5, -.7), .3)],
    6: [((4, 2, .25), 3.5), ((1, -3, .2), 1.6), ((-2, 0, 1), -2)],
    8: [((0,), .5), ((2,), .880797078), ((-1,), .268941421), ((-8,), .000335350)],
    9: [((2, .5, 1), -.5), ((2, .5, 0), .5), ((-1, .8, 1), .064), ((0, .3, 0), 0)],
    10: [(([2, 3], [4, -1]), 5), (([1, 2, 3], [-1, .5, 2]), 6), (([3], [-2]), -6)],
}


def check_python(i, fn, result, settings):
    if i in CASES:
        for args, expected in CASES[i]:
            case = f"{TASKS[i]['name']}{args}".replace(",)", ")")
            near(fn(*args), expected, case)
            result["checks"].append(case)
    elif i == 3:
        for ids, held, expect in [
            ([11, 73, 11], {73}, ([0, 2], [1])),
            ([101, 23, 37, 73, 11, 73], {101, 73}, ([1, 2, 4], [0, 3, 5])),
            ([8, 9], {10}, ([0, 1], [])),
        ]:
            actual = answer(fn(ids[:], held.copy()))
            if not isinstance(actual, (tuple, list)) or tuple(actual) != expect:
                raise Retry(f"世界编号 {ids}，留出 {held}。应返回 {expect}，实际是 {brief(actual)}。要交回行号。")
            result["checks"].append(f"留出世界 {sorted(held)}")
        worlds = [seed for seed, _, _ in records()]
        train, val = fn(worlds, set(VALIDATION))
        if list(train) != [j for j, w in enumerate(worlds) if w in TRAIN] or list(val) != [j for j, w in enumerate(worlds) if w in VALIDATION]:
            raise Retry("小例子通过了。换成 644 条记录时，请检查是否按世界分组，并保持行号顺序。")
        result["message"] = f"你的函数分出了 {len(train)} 条训练记录、{len(val)} 条验证记录，没有世界同时出现在两边。"
    elif i == 5:
        for f, x, h, target, label in [
            (lambda t: t*t, 3, .1, 6, "f(t) = t²"),
            (lambda t: 5-3*t, 2, .4, -3, "f(t) = 5 − 3t"),
            (lambda t: t*t, 0, .01, 0, "f(t) = t²"),
            (lambda t: t**3, 1, .5, 3.25, "f(t) = t³"),
        ]:
            trial = f"{label}，x = {x}，h = {h}"
            near(fn(f, x, h), target, trial)
            result["checks"].append(trial)
    elif i == 7:
        for steps, lr, expected in [(0, .1, (0., 0.)), (1, .2, (.4, .4)), (2, .2, (.72, .64)), (3, .5, (1.75, 1))]:
            trace = []

            def grad(w, b):
                trace.append((w, b))
                return w - 2, 2 * (b - 1)

            w, b = answer(fn(0., 0., grad, lr, steps))
            if len(trace) != steps:
                raise Retry(f"要求走 {steps} 步，实际求了 {len(trace)} 次梯度。每轮只在同一个起点求一次。")
            label = f"从 (0, 0) 出发，梯度为 (w−2, 2b−2)，学习率 {lr}，走 {steps} 步"
            near(w, expected[0], label + " 的 w")
            near(b, expected[1], label + " 的 b")
            result["checks"].append(f"{steps} 轮更新")
        trace = []
        lr, steps = float(settings.get("lr", .07)), int(settings.get("steps", 12))
        if not (.01 <= lr <= 1.1 and 1 <= steps <= 35):
            raise Retry("把学习率和轮数调回实验台的范围。")
        w, b = fn(-.5, -1., grad, lr, steps)
        if len(trace) != steps:
            raise Retry("在实验台选择的轮数下，每轮也应只求一次梯度。")
        trace.append((w, b))
        result["run"] = {"name": "你的手写训练", "params": {"lr": lr, "steps": steps},
                         "line": [float(.5*(u-2)**2+(v-1)**2) for u, v in trace]}
        result["message"] = f"按实验台的设置走了 {steps} 步。现在 w = {w:.4f}，b = {b:.4f}。和你调出来的结果一致吗？"
    if i == 1:
        group, a = int(settings.get("group", 0)), float(settings.get("a", 7.5))
        if not (0 <= group < len(SAMPLES) and 0 <= a <= 10):
            raise Retry("请在实验台上重新选一组读数和预测值。")
        values = SAMPLES[group]
        trial = fn(list(values), a)
        # Compare by decomposing around the sample mean, independently of the student's method.
        from statistics import mean, pvariance
        near(trial, pvariance(values) + (a - mean(values))**2, f"实验台上的样本 {list(values)}，a = {a:g}")
        result["message"] = f"用你的函数计算实验台第 {group+1} 组读数，a = {a:g} 时，平均平方误差为 {trial:.4f}。"
    if i == 2:
        items = [(int(x[0]), y) for seed, x, y in records() if seed in TRAIN]
        groups, labels = map(list, zip(*items))
        rates = [fn(groups[:], labels[:], g) for g in (0, 1)]
        for value, expected in zip(rates, [5 / 83, 173 / 305]):
            near(value, expected, "原作训练集的分组频率")
        result["message"] = f"你的函数算出了两组样本频率。无近食 {rates[0]:.1%}，有近食 {rates[1]:.1%}。"


def check_torch(i, fn, request, result):
    import torch
    from torch import nn

    torch.manual_seed(42)
    torch.set_num_threads(1)
    if i == 11:
        for data, weights, bias, expected in [
            ([[1., 0], [0, 1], [1, 1]], [[2.], [-2.]], 1., [.95257413, .26894142, .73105858]),
            ([[1., 2, 3]], [[1.], [-2.], [1.]], -1., [.26894142]),
        ]:
            x = torch.tensor(data)
            w, b = torch.tensor(weights, requires_grad=True), torch.tensor([bias], requires_grad=True)
            p = answer(fn(x, w, b))
            if not torch.is_tensor(p) or tuple(p.shape) != (len(x), 1):
                raise Retry(f"{len(x)} 条记录需要 [{len(x)}, 1] 的张量。保留最后的输出列。")
            for j, v in enumerate(expected):
                near(p[j, 0].detach().item(), v, f"第 {j+1} 行 {data[j]}，权重 {weights}，偏置 {bias}")
            if not p.requires_grad or any(g is None for g in torch.autograd.grad(p.sum(), (w, b), allow_unused=True)):
                raise Retry("数值对了，但梯度没有传回 w 和 b。去掉中间的 .item()、.detach() 或重新构造张量的操作。")
            result["checks"].append(f"{list(x.shape)} → {list(p.shape)}")
    elif i == 12:
        for weight, xs, ys, expected in [(1., [1., 2.], [2., 4.], -5.), (0., [-1., 1.], [3., 0.], 3.), (2., [1.], [2.], 0.)]:
            w = torch.tensor(weight, requires_grad=True)
            w.grad = torch.tensor(7.)
            value = answer(fn(w, torch.tensor(xs), torch.tensor(ys)))
            if torch.is_tensor(value):
                raise Retry("最后需要一个普通数值。对标量梯度使用 .item()。")
            near(value, expected, f"w = {weight}，x = {xs}，y = {ys}。注意清空旧梯度")
            near(w.grad, expected, "反向传播后 w.grad 的值")
            near(w.detach(), weight, "这一步只算梯度，w 先不更新")
            result["checks"].append(f"w = {weight}")
    elif i == 13:
        model = nn.Sequential(nn.Linear(1, 1, bias=False), nn.Sigmoid())
        nn.init.zeros_(model[0].weight)
        opt = torch.optim.SGD(model.parameters(), lr=.4)
        x = torch.ones(2, 1)
        for label, loss, weight in [(1., .25, .1), (0., .27560315, -.00473378)]:
            value = answer(fn(model, opt, x, torch.full_like(x, label)))
            if torch.is_tensor(value):
                raise Retry("用 .item() 取出更新前的损失数值。")
            near(value, loss, f"两条标签都是 {label} 的记录，更新前的损失")
            near(model[0].weight.item(), weight, "梯度下降后的权重，请确认清空梯度和更新的顺序")
            result["checks"].append(f"标签为 {label} 的一次更新")
    elif i == 14:
        for d, h in [(2, 8), (4, 5)]:
            model = answer(fn(d, h))
            if not isinstance(model, nn.Sequential):
                raise Retry("请返回完整的 nn.Sequential 网络。")
            parts = list(model)
            linear = [m for m in parts if isinstance(m, nn.Linear)]
            if [(m.in_features, m.out_features) for m in linear] != [(d, h), (h, 1)]:
                raise Retry(f"这次要求的宽度依次为 {d}、{h}、1。请使用传进来的两个尺寸。")
            between = parts[parts.index(linear[0])+1:parts.index(linear[1])]
            if not any(isinstance(m, (nn.Tanh, nn.ReLU, nn.Sigmoid, nn.GELU, nn.LeakyReLU, nn.SiLU, nn.ELU)) for m in between):
                raise Retry("连续两次线性变换仍能合成一次。试着在中间放一个非线性激活函数。")
            if not isinstance(parts[-1], nn.Sigmoid):
                raise Retry("最后用 nn.Sigmoid 把分数转换为概率。")
            out = model(torch.randn(5, d))
            if out.shape != (5, 1) or not out.requires_grad or not torch.isfinite(out).all():
                raise Retry("5 条记录应当给出 [5, 1] 的有限概率，并能传回梯度。")
            result["checks"].append(f"网络 {d} → {h} → 1")
        if "13" in request["previous"]:
            step = inspect_fn(13, request["previous"]["13"])
            torch.manual_seed(42)
            model = fn(2, 8)
            opt = torch.optim.Adam(model.parameters(), lr=.03)
            data = torch.tensor([[0., 0.], [0., 1.], [1., 0.], [1., 1.]])
            targets = torch.tensor([[0.], [1.], [1.], [0.]])
            losses = [float(step(model, opt, data, targets)) for _ in range(160)]
            with torch.no_grad():
                predictions = model(data).flatten().tolist()
                losses.append((model(data) - targets).square().mean().item())
            result["run"] = {"name": "双开关 · 你的网络", "line": losses, "switches": predictions}
            result["message"] = "用你前一课的更新函数训练了 160 轮。对照 00、01、10、11 的输出，判断模型是否学到了规则。"
        else:
            result["message"] = "网络结构检查通过。第 13 课通过后回来运行，就能用自己的代码训练双开关模型。"
    else:
        experiment(fn, request, result, torch)


def experiment(train, request, result, torch):
    previous = request["previous"]
    if not {"13", "14"}.issubset(previous):
        raise Retry("需要你在第 13 课写的更新函数和第 14 课搭的网络。完成这两处代码检查后再来。")
    step, build = (inspect_fn(j, previous[str(j)]) for j in (13, 14))
    cfg = request["settings"]
    if cfg.get("feature", 0) != 0:
        raise Retry("回到动手实验，先选出预测时就能取得的线索。")
    epochs, width, rate = int(cfg["epochs"]), int(cfg["width"]), float(cfg["lr"])
    if not (1 <= epochs <= 400 and 1 <= width <= 64 and .0001 <= rate <= .5):
        raise Retry("请在实验台的范围内设置轮数、隐藏层宽度和学习率。")
    rows = list(records())

    def tensors(seeds):
        points = [(x, y) for seed, x, y in rows if seed in seeds]
        return (torch.tensor([x for x, _ in points], dtype=torch.float32),
                torch.tensor([[y] for _, y in points], dtype=torch.float32))

    x, y = tensors(TRAIN)
    vx, vy = tensors(VALIDATION)
    torch.manual_seed(42)
    model = build(x.shape[1], width)
    optimizer = torch.optim.Adam(model.parameters(), lr=rate)
    history, valid, step_losses = [], [], []

    @torch.no_grad()
    def measure():
        model.eval()
        history.append((model(x) - y).square().mean().item())
        valid.append((model(vx) - vy).square().mean().item())
        model.train()

    def measured_step(net, opt, inputs, targets):
        if net is not model or opt is not optimizer or inputs is not x or targets is not y:
            raise Retry("把传进来的模型、优化器和原始整批数据交给 train_step。每轮接着上次的参数训练。")
        if len(step_losses) >= epochs:
            raise Retry(f"只需要调用 {epochs} 次 train_step。请检查循环边界。")
        loss = float(answer(step(model, optimizer, x, y)))
        near(loss, history[-1], "请用完整训练集做一步，返回这次更新前的损失", 2e-4)
        step_losses.append(loss)
        measure()
        return loss

    measure()
    returned = answer(train(model, optimizer, x, y, measured_step, epochs))
    if len(step_losses) != epochs or not isinstance(returned, list) or len(returned) != epochs:
        raise Retry(f"需要 {epochs} 次更新和同样长的误差列表。实际更新了 {len(step_losses)} 次。")
    for j, (a, b) in enumerate(zip(returned, step_losses)):
        near(a, b, f"列表中第 {j+1} 次的误差")
    model.eval()
    with torch.no_grad():
        scores = []
        for world in VALIDATION:
            inputs, targets = tensors([world])
            scores.append([world, len(targets), (model(inputs) - targets).square().mean().item()])
        base = ((vy - y.mean()) ** 2).mean().item()
    if not all(math.isfinite(v) for v in history + valid):
        raise Retry("误差出现无穷或非数值，请减小学习率再试。")
    result["run"] = dict(name="觅食实验 · 你的网络", line=history, valid=valid,
                         worlds=scores, baseline=base, params=cfg)
    result["checks"].extend(["训练集独立", f"调用 {epochs} 次", "逐轮损失一致"])
    result["message"] = (f"验证误差 {valid[-1]:.4f}，固定预测基线 {base:.4f}。"
                         "比较两个验证世界，想想只看总平均会漏掉什么。")


def run(request):
    i = int(request["index"])
    source = request["code"]
    result = dict(ok=False, checks=[], message="")
    output = Capture()
    try:
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            fn = inspect_fn(i, source)
            if i <= 10:
                check_python(i, fn, result, request.get("settings", {}))
            else:
                check_torch(i, fn, request, result)
        result["ok"] = True
        if not result["message"]:
            result["message"] = "所有样例都通过了。合上提示，换一道题检验自己。"
        json.dumps(result, allow_nan=False)
    except Retry as e:
        result["message"] = str(e)
    except SyntaxError as e:
        kind = "检查这一行和上一行的缩进。" if isinstance(e, IndentationError) else "检查括号、冒号和运算符。"
        result["message"] = f"第 {e.lineno} 行有语法问题。{kind} {e.msg}"
        result["line"] = e.lineno
    except ModuleNotFoundError as e:
        result["message"] = f"运行环境缺少 {e.name}。请先查看项目里的《开始学习.md》。"
    except BaseException as e:
        result["ok"] = False
        result.pop("run", None)
        frame = next((f for f in reversed(traceback.extract_tb(e.__traceback__))
                      if f.filename in {item["file"] for item in TASKS}), None)
        where = ""
        if frame:
            where = f"{frame.filename} 第 {frame.lineno} 行。"
            if frame.filename == TASKS[i]["file"]:
                result["line"] = frame.lineno
        hints = {NameError: "检查变量是否先赋值、前后拼写是否一致。", ZeroDivisionError: "先看分母为什么变成了 0。",
                 IndexError: "列表第一项的下标是 0，最后一项是长度减 1。", TypeError: "核对变量类型、函数的参数和返回值。",
                 RuntimeError: "核对张量的行列、数据类型和梯度。", OverflowError: "数值过大，检查指数和学习率。"}
        result["message"] = f"{where}{hints.get(type(e), '')} {type(e).__name__} · {brief(e)}"
    result["log"] = output.getvalue().strip()
    return result


if __name__ == "__main__":
    payload = json.load(sys.stdin)
    print(json.dumps(run(payload), ensure_ascii=True, allow_nan=False))
