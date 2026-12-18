"use strict";

// 小例子与作答文件分开，读一段短程序，猜输出后再自行核对。
const readings = [null,
  ["累加与缩进","程序会打印几次？最后一行是什么？",
`total = 0
for x in [2, 4, 1]:
    total += x
    print(total)
print("结束", total)`,
"2\n6\n7\n结束 7",
"total += x 相当于把原来的 total 和 x 相加，再存回 total。前一个 print 在循环内，最后一个在循环外。函数遇到 return 会立刻结束。"],
  ["两列一起读","哪几个字母会加入 picked？",
`picked = []
for tag, name in zip([1, 2, 1], ["A", "B", "C"]):
    if tag == 1:
        picked.append(name)
print(picked)`,
"['A', 'C']",
"zip 每次从两列中各取一个值。== 用来比较，= 用来赋值。append 把一个新元素接到列表末尾。"],
  ["行号和内容","打印出来的是行号还是字母？",
`for i, name in enumerate(["甲", "乙", "丙"]):
    if name in {"乙", "丙"}:
        print(i)`,
"1\n2",
"enumerate 给出位置和内容。位置从 0 开始。花括号里的集合可以用来判断某个值是否属于它。"],
  ["参数的位置","交换两个输入，结果会一样吗？",
`def gap(a, b):
    return a - b

print(gap(5, 2), gap(2, 5))`,
"3 -3",
"调用函数时，按位置传入的第一个数交给 a，第二个数交给 b。Python 里连写 wx 只代表一个名字，相乘要写 w * x。"],
  ["把函数当作输入","f 在这次调用里是哪一个函数？",
`def square(x):
    return x ** 2

def read(f, x):
    return f(x + 1)

print(read(square, 2))`,
"9",
"只写 square 表示把函数本身交给 read。读到 f(x + 1) 时才真正计算 square(3)。"],
  ["正负号与步长","如果一个变化量已经带负号，减去它会发生什么？",
`start = 3
delta = -2
print(start + delta, start - delta)`,
"1 5",
"学习率通常是正数，坡度本身有正负。先在纸上检查左右两种方向都能工作。"],
  ["重复和拆包","range(2) 会重复几次？右边取的是哪一轮的值？",
`a, b = 1, 3
for k in range(2):
    a, b = b, a + b
    print(k, a, b)`,
"0 3 4\n1 4 7",
"逗号把一对结果分给两个变量。Python 先算完整个右边，再写入左边，这样更新第二个数时仍然用的是旧值。"],
  ["指数和括号","两种写法的分母一样吗？",
`import math
v = math.exp(0)
print(1 / 2 + v, 1 / (2 + v))`,
"1.5 0.3333333333333333",
"exp(0) 是 1。没有括号时乘除先于加减。调试复杂算式时，可以给中间结果取个短名字。"],
  ["局部变化如何相乘","第一段乘 2，第二段乘 3，输入动 0.1 后输出动多少？",
`def chain(x):
    u = 2 * x
    return 3 * u

print(round(chain(1.1) - chain(1), 2))`,
"0.6",
"这里每段的变化率固定，所以整体正好放大 6 倍。曲线上的变化率随位置变化，要在当前点计算每一段。round 的第二个参数指定小数位。"],
  ["列表相乘的含义","把一个列表乘 2，会让列表里的每个数都翻倍吗？",
`xs = [1, 3]
print(xs * 2)
for x, y in zip(xs, [8, 6]):
    print(x, y)`,
"[1, 3, 1, 3]\n1 8\n3 6",
"普通列表乘一个整数会重复列表。要按位置成对计算，可以用 zip 取出每一对数。"],
  ["张量与维度","张量可以先当成一张数表。取一列时，哪种写法还保留列维度？",
`import torch
x = torch.tensor([[1., 2.], [3., 4.]])
print(list(x[:, 0].shape))
print(list(x[:, 0:1].shape))`,
"[2]\n[2, 1]",
"冒号代表选取所有行。整数下标拿掉一维，切片 0:1 保留这一维。[2] 和 [2, 1] 在后续运算中可能产生完全不同的结果。"],
  ["反向传播留下什么","y 是一个数。y 变快还是变慢，取决于 x 的系数。这里 x.grad 是多少？",
`import torch
x = torch.tensor(2., requires_grad=True)
y = 3 * x + 1
y.backward()
print(x.item(), x.grad.item())`,
"2.0 3.0",
"自己创建、需要求导的 x 是这里的叶子张量。backward 计算 y 对 x 的导数，存到 x.grad。它没有改变 x 的数值。item 把单个元素读成 Python 数。"],
  ["张量和数值","下面哪个变量还能把梯度传回 x？",
`import torch
x = torch.tensor([1., 3.], requires_grad=True)
a = x.mean()
b = a.item()
print(a.requires_grad, type(b).__name__)`,
"True float",
"a 仍然连接着原来的计算过程。b 适合记进日志。优化器是专门修改参数的对象，zero_grad 清掉旧梯度，step 用当前梯度走一步。"],
  ["线性层与宽度","两行输入，每行三个数。这个层会输出几行几列？",
`import torch
from torch import nn
layer = nn.Linear(3, 5)
x = torch.zeros(2, 3)
print(list(layer(x).shape))`,
"[2, 5]",
"Linear(3, 5) 学习五组不同的权重和偏置，每条输入变成五个数。nn.Sequential 把各层的调用串起来。Tanh 将数值压到 −1 到 1 之间，ReLU 把负值变成 0。"],
  ["记录每一次结果","把 append 放在循环外，记录的长度会有什么变化？",
`values = []
for i in range(3):
    v = i ** 2
    values.append(v)
print(values)`,
"[0, 1, 4]",
"在循环内，每一次的值都会追加到同一份列表里。训练时别为了记录损失而多运行一步。本课用 Adam 优化器，它会利用此前的梯度调整每个参数的步长。"]
];
