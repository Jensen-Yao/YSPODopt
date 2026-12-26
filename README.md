[![YSPODopt · 数学优化求解器 · 整数生产计划在 (3, 8) 取得最优值 47](production.svg)](https://jensen-yao.github.io/YSPODopt/)

<p align="center">
  <a href="https://jensen-yao.github.io/YSPODopt/"><b>交互演示</b></a>　·　
  <a href="https://github.com/Jensen-Yao/YSPODopt/releases/tag/v0.4.4"><b>下载 0.4.4</b></a>　·　
  <a href="YSPODopt.md">用户手册</a>　·　
  <a href="YSP-language.md">YSP 语言</a>　·　
  <a href="#english">English</a>
</p>

**YSPODopt** 是本地运行的数学优化求解器。用 YSP 描述生产、排班和资源分配问题，或直接读取 LP、MPS 模型。命令行可以输出 JSON，Python 与 Java 17+ 接口支持建模、求解和验解。

## 下载用户版

以下两个统一多语言用户包都包含**独立命令行、可选 Python 扩展、Java 17+ JNI 接口（`java/yspodopt.jar`）**、中文手册和 28 个示例模型。**只用命令行时无需安装 Python 或 JDK；只用 Java 时无需安装 Python。**

| 平台 | 统一用户包（CLI + Python + Java） | 系统环境 | 可选多语言接口 |
| --- | --- | --- | --- |
| Windows x64 | [下载 ZIP · 7.46 MiB][win] | [VC++ x64 运行库][vc] | CPython 3.14 x64 · Java 17+ JNI (`bin/`) |
| Linux x86-64 | [下载 tar.gz · 9.38 MiB][linux] | Ubuntu 24.04 已验证，需系统 C/C++ 运行库、zlib 和 libblas.so.3 | CPython 3.12 x86-64 · Java 17+ JNI (`lib/`) |

**快速文档入口**　[Java 17+ 示例与部署](Java.md) · [Python 研究接口](RESEARCH.zh-CN.md) · [用户手册](YSPODopt.md) · [YSP 语言规范](YSP-language.md)

0.4.4 全面升级通用大规模 MIP/LP 内核，新增并发根 LP（Simplex 与 IPX/HiPO 竞速）、并行强分支与动态工作窃取、Fortet 隐含二元与实系数流覆盖割、6+2 多路并发 MIP 组合及动态核心回收。Linux 用户包内置 HiPO（搭配 OpenBLAS 时建议设 `OPENBLAS_NUM_THREADS=1`），Windows 使用单纯形法和 IPX。可选的 [Python 研究接口](RESEARCH.zh-CN.md) 支持分别验证候选点和目标界。时间限制为软限制，限时可行解仍需检查最优性状态。

下载后对照 [SHA256SUMS][sha] 校验文件，再完整解压。GitHub 自动生成的 *Source code* 只包含本仓库的文档和网站，求解器请从上表下载。

<details>
<summary>如何核对 SHA-256？</summary>

把压缩包和校验清单放到同一目录。Windows PowerShell 可运行以下命令，确认返回 True。

```powershell
$file = 'YSPODopt-0.4.4-user-windows-x64.zip'
$hash = (Get-FileHash $file -Algorithm SHA256).Hash
(Get-Content SHA256SUMS) -contains "$hash  $file"
```

Linux 可只检查已下载的文件。

```sh
sha256sum --check --ignore-missing SHA256SUMS
```

</details>

## 第一次求解

工厂有 14 小时可用。产品 x 每件占 2 小时，利润为 5，最多生产 10 件。产品 y 每件占 1 小时，利润为 4，最多生产 8 件。两种产品都只能整件生产。

随包的 `examples/production.ysp` 用下面的模型表示这个问题。

```text
model production
option threads = 1
option time_limit = 30
var x type=integer ub=10
var y type=integer ub=8
maximize: 5*x + 4*y
constraint hours: 2*x + y <= 14
solve
display status, objective, values
end
```

进入解压后的用户包根目录，用对应平台的命令检查模型并求解。

**Windows · PowerShell**

```powershell
.\bin\yspodopt.exe check examples/production.ysp
.\bin\yspodopt.exe examples/production.ysp --threads 1 --json
```

**Linux · Shell**

```sh
./bin/yspodopt check examples/production.ysp
./bin/yspodopt examples/production.ysp --threads 1 --json
```

> **OPTIMAL　·　利润 47　·　x = 3，y = 8**<br>
> 先用 8 小时生产单位工时利润更高的 y，再用剩余 6 小时生产 3 件 x。总利润为 5 × 3 + 4 × 8 = 47。[打开可行域演示](https://jensen-yao.github.io/YSPODopt/)

换成自己的模型后，可加 `--time-limit 60` 限时 60 秒。请先看 `status` 和 `feasible`。如果到了时限仍有可行解，用 `objective`、`bound`、`gap` 判断离最优还有多远，用 `quality` 检查违反量。模型可引用外部文件，请只打开可信来源的模型。

## 在 Python 中验解

在包根目录创建虚拟环境。安装随包的 `yspodoptpy` 会同时安装 NumPy，需要可用的软件源或本地缓存。

<details>
<summary>Windows · CPython 3.14</summary>

```powershell
py -3.14 -m venv .venv
$wheel = (Get-ChildItem .\wheel\yspodoptpy-*.whl).FullName
.\.venv\Scripts\python.exe -m pip install $wheel
.\.venv\Scripts\python.exe
```

</details>

<details>
<summary>Linux · CPython 3.12</summary>

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install wheel/yspodoptpy-*.whl
.venv/bin/python
```

</details>

在 Python 解释器中读取同一个模型，并把返回的变量值代回原模型。

```python
import yspodoptpy as ysp

m = ysp.YSPODModel()
r = m.read("examples/production.ysp").solve()
print(r.status.value)
if r.feasible and m.verify(r.values).feasible:
    print(r.objective, r.values)
```

## 从业务问题选择示例

| 你想决定什么 | 建模方法 | 打开包内的 `examples/` |
| --- | --- | --- |
| 应该从哪些仓库发货 | 稀疏线路、索引求和、外部数据 | `logistics.ysp` 与 `logistics.data` |
| 哪些工厂开工，各开几批、产多少吨 | 混合整数线性规划 MILP、指示约束 | `factory.ysp` |
| 怎样安排班次并平衡负荷 | 覆盖约束、最大负荷 | `shift_balance.ysp`、`load_balance.ysp` |
| 怎样处理分段计费 | 分段线性函数 | `tariff.ysp` |
| 怎样控制组合风险或批次偏差 | 二次目标 QP、MIQP | `portfolio.ysp`、`lots_miqp.ysp` |
| 如何在二次容量约束下选择整数产量 | 二次约束 QCP、MIQCP | `disk_qcp.ysp`、`capacity_miqcp.mps` |
| 怎样平衡设备数量、吞吐量和运行费 | 混合整数非线性规划 MINLP | `throughput_minlp.ysp` |

非线性 NLP 和 MINLP 功能处于**工程预览**阶段。请用 YSP 或 Python 组合内置函数，尽量为非线性变量给出紧的有限上下界。代数模型不执行任意外部函数。部分厂商 LP、MPS 扩展暂不支持。详细范围见[用户手册](YSPODopt.md)和[语言规范](YSP-language.md)。

## Python 黑盒优化

遇到只能通过仿真求值的目标时，可用 `yspodoptpy.blackbox.optimize` 在有限区间内搜索。以下例子用整数台数和连续速率满足最低产量。

```python
from yspodoptpy.blackbox import optimize

r = optimize(lambda x: 2*x[0] + x[1]**2, [(1, 6), (0, 4)],
             integer=(0,), constraints=(lambda x: 6-x[0]*x[1],),
             method="bayes", seed=17, max_evaluations=80)
print(r.status, r.best)
```

`best` 是已评估的可行点中目标最好的一个。黑盒搜索不提供全局最优证明。用法和停止条件见[用户手册](YSPODopt.md)。

## English

YSPODopt solves mathematical optimization models locally. Download the [Windows x64 ZIP][win] or [Linux x86-64 archive][linux], verify the [SHA-256 checksums][sha] and extract the full package. Run the production example above from the extracted directory. Expect `OPTIMAL`, objective 47, x = 3 and y = 8.

On Linux, install the system BLAS runtime (`libblas.so.3`) and zlib. Each unified archive includes the standalone CLI (YSP, LP and MPS), optional Python wheels (CPython 3.14 on Windows, 3.12 on Linux), and the Java 17+ JNI interface (`java/yspodopt.jar` with native libraries in `bin/` on Windows and `lib/` on Linux; see [Java.md](Java.md)). Algebraic nonlinear optimization is a preview with a limited set of built-in functions. Python also provides bounded derivative-free and Bayesian search through `yspodoptpy.blackbox.optimize`. Sampled points carry no global optimality guarantee. The manuals are in Chinese.

## 许可与反馈

YSPODopt 采用 MIT 许可发布，许可与第三方组件声明随包提供，详见包内 `LICENSE.txt`、`AUTHORS`、`THIRD_PARTY_NOTICES.md` 和 `licenses/`。

[提交问题](https://github.com/Jensen-Yao/YSPODopt/issues/new)时请附版本、平台、命令和脱敏后的最小示例。公开讨论中请勿上传业务数据、凭据或内部路径。

[win]: https://github.com/Jensen-Yao/YSPODopt/releases/download/v0.4.4/YSPODopt-0.4.4-user-windows-x64.zip
[linux]: https://github.com/Jensen-Yao/YSPODopt/releases/download/v0.4.4/YSPODopt-0.4.4-user-linux-x86_64.tar.gz
[sha]: https://github.com/Jensen-Yao/YSPODopt/releases/download/v0.4.4/SHA256SUMS
[vc]: https://aka.ms/vs/17/release/vc_redist.x64.exe
