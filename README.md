# deepL · 深度学习实验室

从一组样本的平均数出发，亲手写出第一个能训练的神经网络。每课先操作图表，再补一个 Python 函数，最后换题独立复做。你写的更新函数和网络会用在最后的觅食实验里。

[**下载 Windows x64 完整版**](https://github.com/zx1414/deepL/releases/latest/download/deepL-win64.zip)　·　[下载轻量版](https://github.com/zx1414/deepL/releases/latest/download/deepL-win64-lite.zip)　·　[全部版本与校验文件](https://github.com/zx1414/deepL/releases)　·　[学习指南](开始学习.md)

![第 1 课中拖动预测值，观察六次测量的平均平方误差](docs/first-step.png)

## 第一次打开

1. 下载上面的 ZIP，全部解压到一个可以写入的文件夹。推荐完整版，内含 Python 和 CPU 版 PyTorch。轻量版适合先做 Python 热身和前 10 课。
2. 双击 **开始学习.cmd**。本地窗口会打开第一课。拖动橙色圆点，找到你认为预测误差最小的位置，点「检查我的选择」。
3. 打开「写代码」。把自己的计算写进函数，按 **Ctrl + Enter** 检查。语法生疏时，可以先点「读一段」猜一猜短程序的输出，或者试试左下角的 Python 热身。

Windows 版本使用 Edge 或默认浏览器显示本地界面。日常练习和训练都可离线进行，不需要独立显卡。若完整包在加载 PyTorch 时报缺少 MSVCP140 等运行库，请参照[微软的 Visual C++ 运行库说明](https://learn.microsoft.com/zh-cn/cpp/windows/latest-supported-vc-redist?view=msvc-170)检查 x64 运行库。

## 四章十五课

| 课次 | 你动手做什么 |
| --- | --- |
| 01–03 | 从样本均值推到平方损失，估计条件概率，按完整世界划分训练和验证数据 |
| 04–07 | 调一条直线，估计坡度，控制学习率，写出自己的训练循环 |
| 08–11 | 把分数转成概率，沿计算路径求导，理解矩阵形状，做第一批张量预测 |
| 12–15 | 自动求导、更新一次、搭建隐藏层，再用自己的代码训练觅食预测网络 |

![代码区只给函数骨架，可以独立作答、分级查看提示并运行检查](docs/editor.png)

第 14 课用双开关问题检验隐藏层能表达什么。第 15 课使用[生态模拟游戏](https://github.com/zx1414/adaptive-orbit-ecosystem)的 644 条记录，预测一个核在接下来 12 帧能否吃到食物。你可以改变网络宽度、学习率或轮数，比较训练曲线和两个验证世界的表现，导出 CSV。

## 保存与升级

代码、笔记、错题和实验结果都保存在程序旁的 **我的练习** 文件夹。换电脑或升级时先关掉旧窗口，把整个文件夹复制到新程序旁边。运行检查会执行你写的本地 Python，请只运行可信的代码。

## 从源码运行

使用 64 位 Python 3.13。前 10 课仅使用标准库，后 5 课的代码检查需要 PyTorch。下面的命令适用于 Windows PowerShell。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\开始学习.cmd
```

用 `.\开始学习.cmd --no-open` 可在终端查看本机访问地址。使用其他系统时，可以从已装好依赖的 Python 环境运行 `python app.py --no-open`，再手动打开给出的地址。

## 验证与打包

```powershell
.\.venv\Scripts\python.exe -B -X utf8 -m unittest discover -s tests -v
.\.venv\Scripts\python.exe -B -X utf8 tools\build_windows.py
```

测试全部使用临时练习册。打包脚本在 Windows x64 上使用 [Python 3.13.17 嵌入版](https://www.python.org/downloads/release/python-31317/) 和 [校验值固定的依赖包](tools/windows-wheels.txt)，输出两份 ZIP 与 `dist/SHA256SUMS.txt`。只打包明确列出的程序和课程文件，不读取个人作答、浏览器缓存或本机虚拟环境。

本项目使用 [MIT 许可证](LICENSE)。Windows 发行包中 Python 和第三方依赖的许可文件分别保留在 `runtime/LICENSE.txt` 和 `runtime/Lib/site-packages` 内。
