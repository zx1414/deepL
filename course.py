"""每次只交给学习者一个函数。示例用于说明输入输出，不填入作答区。"""

from __future__ import annotations

from pathlib import Path
import csv

ROOT = Path(__file__).resolve().parent
TRAIN = (11, 23, 37)
VALIDATION = (73, 101)
FEATURES = ("near", "visible", "speed", "energy")
SAMPLES = ((2, 3, 4, 6, 7, 8), (1, 2, 3, 4, 5, 6), (3, 5, 6, 7, 8, 10),
           (1, 1, 2, 3, 6, 8), (2, 2, 3, 4, 4, 9))


def task(signature, comment, objective, example, hint1, hint2, imports=""):
    code = (imports + "\n\n" if imports else "") + f"def {signature}:\n    # {comment}\n    return None\n"
    return dict(name=signature.partition("(")[0], starter=code, objective=objective,
                example=example, hints=[hint1, hint2])


TASKS = [
    task("minutes(seconds)", "把秒换成分钟，保留小数",
         "seconds 是秒数。请返回对应的分钟数。只需要改 return 后面的 None。",
         "minutes(90) → 1.5",
         "在 Python 里，斜杠 / 表示除法。", "先想想 120 秒是几分钟，怎样从 120 得到它？"),
    task("mse(values, a)", "values 是非空列表，a 是同一个预测值",
         "对每个观测值计算它与 a 的差的平方，最后返回这些平方的平均值。先用两项手算核对。",
         "mse([1, 3], 2) → 1.0",
         "先准备一个总和。用 for y in values: 依次取出每个 y，循环体要再缩进四格。",
         "平方写成 (y - a) ** 2。等循环结束再除以 len(values)，注意 return 的缩进。"),
    task("group_rate(groups, labels, wanted)", "只统计组别等于 wanted 的那些记录",
         "groups 和 labels 是等长列表。组别用 0 或 1 表示，标签 1 表示吃到了食物。返回指定组的成功比例。题目保证这组至少有一条记录。",
         "group_rate([0, 1, 1], [1, 0, 1], 1) → 0.5",
         "分母是这一组的记录数。用 zip(groups, labels) 同时取两列。",
         "可以先建空列表，在组别符合时用 .append() 收集标签，再对收集到的标签求平均。"),
    task("split_worlds(worlds, held)", "返回两个列表，分别放训练行号和验证行号",
         "worlds 是每行所属的世界编号。held 是留给验证的编号集合。返回 (训练行号列表, 验证行号列表)，行号从 0 开始，各自保持原顺序。",
         "split_worlds([11, 73, 11], {73}) → ([0, 2], [1])",
         "enumerate(worlds) 能同时给出行号和世界编号。先准备两个空列表。",
         "用 world in held 判断归属，分别追加行号。想一想为什么不能只看行号的奇偶。"),
    task("predict(x, w, b)", "用一个输入算出一个预测值",
         "x 是读数，w 是每增加一个单位 x 时预测值的改变量，b 是 x 为 0 时的预测。请返回直线在 x 处的高度。",
         "predict(3, 2, -1) → 5",
         "先试 x 为 0 和 1 的情况。", "Python 的乘号必须写出来。例如三倍 x 写作 3 * x。"),
    task("slope(f, x, h)", "在 x 左右各走 h，估计 f 的坡度",
         "f 是能调用的函数，h 是正数。取等距的左右两点，用割线斜率估计 x 处的导数。返回一个数。",
         "slope(lambda t: t ** 2, 3, 0.1) → 约 6",
         "调用 f(x + h) 可以取到右侧的函数值。lambda t: t ** 2 表示一个把 t 平方的函数。",
         "高度差和水平距离都用右边减左边。检查两点之间相隔的是 h 还是 2h。"),
    task("update(value, grad, lr)", "根据当前位置的梯度，返回更新后的参数",
         "grad 是损失对参数的导数，lr 是学习率。按梯度下降的方向调一次参数，返回新值。",
         "update(4, 2, 0.25) → 3.5",
         "坡度为正时，走向更小的参数通常能让损失下降。", "学习率与坡度的乘积有正负号。检查负梯度时新值是否真的变大。"),
    task("fit(w, b, gradients, lr, steps)", "每轮先取两个梯度，再同时更新 w 和 b",
         "gradients(w, b) 会给出 (dw, db)。按给定学习率重复更新 steps 次，最后返回 (w, b)。steps 可以是 0。",
         "走 0 步，fit 应返回原来的 (w, b)",
         "用 for _ in range(steps): 重复。一次调用 dw, db = gradients(w, b) 就能拿到同一个起点的两个坡度。",
         "用上一课的更新规则分别算出 w 和 b。两次更新之间别重新求梯度，return 放在循环外。"),
    task("sigmoid(z)", "把实数分数变成概率",
         "用 S 形函数 σ(z) = 1 / (1 + exp(−z)) 把输入映射到 0 和 1 之间。题目中的 z 在 −20 到 20 之间。",
         "sigmoid(0) → 0.5",
         "math.exp(t) 表示 e 的 t 次方。", "检查 −z 的负号，以及分母 1 和指数项外面的括号。", "import math"),
    task("grad_w(x, p, y)", "p 是已算好的概率，y 是 0 或 1",
         "模型依次计算 z = wx + b，p = σ(z)，L = (p − y)²。已知 x、p、y，返回单条记录对 w 的梯度，不用求 b 的梯度。",
         "grad_w(2, 0.5, 1) → −0.5",
         "从终点倒着写三项局部导数。先算损失对 p 的导数，再问 p 如何随 z 变化。",
         "σ 的导数可以用 p 和 1 − p 相乘表示。最后一段需要 z 对 w 的导数，b 在这里是常量。"),
    task("dot(row, weights)", "两个列表一样长，返回一个数",
         "把一条记录的各个特征和对应权重相乘，然后把所有乘积加起来。维度不固定。",
         "dot([2, 3], [4, -1]) → 5",
         "先手算两个数分别乘上对应权重的结果。", "用 zip(row, weights) 配对，每拿到一对就把乘积累加。"),
    task("batch(x, w, b)", "x 为 [N, D]，w 为 [D, 1]，b 为一个数",
         "用 PyTorch 一次计算 N 条记录的概率。先做矩阵乘法，再加偏置，最后用 sigmoid。返回形状 [N, 1] 的张量，保留梯度。",
         "3 条记录、2 个特征 → 返回形状 [3, 1]",
         "在 Python 中，@ 表示矩阵乘法，* 对张量进行逐元素乘法。",
         "直接对计算结果使用 torch.sigmoid。保留最后那一列，别用 .item() 或 .tolist()。", "import torch"),
    task("autograd_w(w, x, y)", "w 是标量叶子张量，x 和 y 是一维张量",
         "预测值为 w 乘 x。清掉 w 的旧梯度，对整批数据求平均平方误差，再让 PyTorch 反向传播。返回 w 的梯度数值，先不要更新 w。",
         "w = 1，x = [1, 2]，y = [2, 4] → −5",
         "可用 w.grad = None 清掉已有梯度。对误差张量可以依次调用 .square() 和 .mean()。",
         "对标量损失调用 .backward() 后，查看 w.grad。用 .item() 取得普通数值。", "import torch"),
    task("train_step(model, optimizer, x, y)", "只训练一步，返回更新前的平均平方误差",
         "x 是一批输入，y 是与模型输出形状相同的目标列。调用 model(x) 做预测，让 optimizer 更新参数一次。把这次更新前的平均平方误差作为普通数值返回。",
         "预测都是 0.5，标签为 0 或 1 → 返回 0.25",
         "清旧梯度、预测、计算损失、反向传播、更新。五个动作的顺序有意义。",
         "优化器有 zero_grad() 和 step()。在两者之间对标量损失调用 backward()，最后用 .item() 取值。", "import torch"),
    task("build_model(input_size, hidden_size)", "输入是特征列数和隐藏单元数，返回一个网络",
         "用 nn.Sequential 组合两层 nn.Linear，中间选一个非线性激活，末尾用 nn.Sigmoid。中间层宽度用 hidden_size，每行输出一个概率。",
         "build_model(2, 8) 接收 [N, 2]，输出 [N, 1]",
         "nn.Linear 需要输入宽度和输出宽度。前一层的输出要接得上后一层的输入。",
         "中间层可以试 nn.Tanh() 或 nn.ReLU()。最后一个线性层的输出宽度是 1。", "from torch import nn"),
    task("train(model, optimizer, x, y, train_step, epochs)", "只使用训练数据，每轮调用一次你写的 train_step",
         "在你第 14 课搭的网络上，重复调用第 13 课的一步训练。按顺序记录每一步返回的误差，最后返回误差列表。验证由实验台单独完成。",
         "epochs = 3 → 返回包含 3 个损失值的列表",
         "先建一个空列表。模型和优化器只在外面创建一次，每轮继续使用同一份参数。",
         "传入的 train_step 接受 model、optimizer、x、y。只调用一次就会更新参数并返回误差，把它追加到记录中。"),
]

for index, exercise in enumerate(TASKS):
    exercise["file"] = f"{index:02}_{exercise['name']}.py"


def records():
    with (ROOT / "data" / "foraging.csv").open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            yield int(row["seed"]), [float(row[k]) for k in FEATURES], int(row["ate"])


def data_summary():
    rows = list(records())
    batches = []
    for seed in TRAIN + VALIDATION:
        group = [(x, y) for world, x, y in rows if world == seed]
        batches.append(dict(seed=seed, n=len(group), hits=sum(y for _, y in group),
                            held=seed in VALIDATION))
    groups = []
    for near in (0, 1):
        ys = [y for seed, x, y in rows if seed in TRAIN and x[0] == near]
        groups.append(dict(n=len(ys), hits=sum(ys)))
    return dict(worlds=batches, groups=groups, samples=SAMPLES)
