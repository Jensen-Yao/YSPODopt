# YSPODopt 0.4.4 用户手册

本版为统一多语言用户包，提供独立命令行求解器、可选 Python 接口与 Java 17+ JNI 接口（详见随包 `Java.md`）。支持 YSP、MPS 和 LP 模型，非线性功能处于工程预览阶段。

**第一次使用请先运行生产计划示例，确认最优目标为 47。**

## 0.4.4 更新

- **通用 LP/MIP 内核全面强化**：重构单纯形稠密回退与精确 DSE 权重缓存；新增并行强分支工作池、多核动态工作窃取与跨核共享上界早停；新增并发根 LP（Simplex 与 IPX/HiPO 竞速）与重启并发内点法；增强 Zero-Half mod-2 割平面、实系数流覆盖割、Fortet/McCormick 2 跳隐含二元检测与低固定率时间无关重启保护。
- **多路并发 MIP 组合与动态核心回收**：8 线程默认采用 6+2 互补并发组合与毫秒级 Presolve/LP 联动中断，进入持续并行树搜索后动态回收全部物理核心，加速大规模树搜索同时兼顾确定性。
- **性能验收突破**：在同机 112 算例四档标准面板（`apps64` 64 例 + `transfer48` 48 例，1 线程与 8 线程，60 秒，严格原模型复核 0 无效解）中，四档求解数与 SGM10 全部超过 COPT 并达到或反超 Gurobi 80%+（其中 `apps64` 1T/8T 的 SGM10 分别达到 Gurobi 的 `1.33×` 与 `1.04×`）。
- **平台说明**：Linux x86-64 用户包内置 HiPO，需系统提供 libblas.so.3（建议配合 OpenBLAS 并设置 `OPENBLAS_NUM_THREADS=1` 避免线程嵌套过载）。Windows x64 用户包使用单纯形法和 IPX，不含 HiPO 扩展。限时返回时请分别检查可行性、目标和界，软时限不保证硬实时返回。

## 1　从解压到第一次求解

在解压后的用户包根目录运行以下命令。路径中含空格时用双引号。CLI 无需安装 Python 或其他求解器。

### Windows x64

在 PowerShell 中运行。教程使用 PowerShell 7 和 UTF-8。目标机需有 Microsoft Visual C++ 2015–2022 x64 运行库。保留 `bin` 中的 EXE 与 DLL 在同一目录。

```powershell
.\bin\yspodopt.exe --version
.\bin\yspodopt.exe check .\examples\production.ysp
.\bin\yspodopt.exe .\examples\生产计划.ysp --json
.\bin\yspodopt.exe solve .\examples\production.mps --threads 1 --values
```

检查命令应返回 2 个变量和 1 条约束。三种格式的生产计划最优目标均为 **47**，两种产品的产量分别为 3 和 8。生产工时用量为 `2×3 + 8 = 14`。完整退出码只反映命令是否执行成功，优化结论请看 `status`。

### 随包示例

| 文件 | 使用内容 | 已验证目标 |
|---|---|---:|
| `production.ysp`、`production.lp`、`production.mps` | 相同的整数生产计划 | 47 |
| `生产计划.ysp` | 中文名称、参数、条件上界 | 47 |
| `logistics.ysp` 和 `logistics.data` | 相对路径引入数据、稀疏线路、索引求和 | 8 |
| `conditional_capacity.ysp` | 二次双边指示约束 | 7 |
| `minimum_norm.ysp` | 索引式欧氏范数 | 5 |
| `rotated_cone.ysp` | 旋转二阶锥与连乘 | 20 |
| choices.ysp | 二元开关、等式和双边指示约束、SOS1 | 19 |
| `tariff.ysp` | 非凸分段线性图、负纵坐标 | 2 |
| `portfolio.ysp` | 含交叉项的连续凸二次目标 | 0.875 |
| `inventory.ysp` | 四期生产和库存平衡、按期生成参数、引用上期库存 | 33 |
| `priority.mps` | MPS 指示约束、等式触发和目标方向 | 13 |
| `load_balance.ysp` | 以最大负荷为目标，约束各组最少任务量 | 5 |
| `line_start.ysp` | 有开机费用和工时上限的任务选择 | 10 |
| `shift_balance.ysp`、`precedence_capacity.ysp` | 排班覆盖和带先决关系的分期资源 | 4 和 12 |
| `factory.ysp` | 启用决策、整数批次和连续产量 | 40 |
| `lots_miqp.ysp` | 整数批次与连续负荷的二次偏差 | 0.04 |
| `disk_qcp.ysp`、`disk_miqcp.ysp` | 连续和含整数变量的二次约束 | 25 和 7 |
| `exponential_nlp.ysp` | 连续指数目标 | 约 0.61370564 |
| `throughput_minlp.ysp` | 整数设备数、双线性产能、指数运行费 | 约 9.79366789 |
| `blend_nonconvex.ysp` | 有界非凸双线性目标 | 4 |

## 2　模型与方法的选择

在支持 AVX-512F、AVX-512VL 和 POPCNT 的 x86-64 GCC 或 Clang 构建上，可在运行时启用向量化的非零索引扫描。其他机器仍可使用原有路径。开启默认修复时，求解器会根据当前 LP 点与取整目标的距离引导搜索。在有时间限制的大型混合模型上，如果根节点已耗费较长时间且没有可行解，会限制单个局部子问题的时间，给其他修复方法留出机会。所有候选仍须重算原始约束。

求解器支持小范围整数与有界连续变量的乘积。对于设备数量乘单机速率这类项，内核可以对每个可能的设备数分别表示连续用量。同一整数在多个乘积中共享选择变量。请按业务信息提供有效且尽量紧的上下界。内核会控制辅助列数，范围过大时继续使用空间分支与松弛。

### 交换带二次约束的模型

产品 CLI 和 Python 可以读入带二次行的 LP、自由格式 MPS 和相应的 gzip 文件。随包的 `capacity_miqcp.lp` 和 `capacity_miqcp.mps` 都表示最大化 `8*x + 2*y - x^2`，其中 `x` 为非负整数，`y = 2`，`(x + y)^2 <= 25`。因此 `x` 最大为 3，最优目标为 19。

- LP 的方括号内是实际多项式，写 `[ x^2 + 2 x * y + y^2 ]` 表示完整平方和。只有显式写 `/ 2` 才除以二。二次行的常数请放在右侧。
- 自由格式 MPS 的 `QCMATRIX 行名` 采用 `x'Qx`，交叉项需要录入两条对称记录。上例两个对角值为 1，两个非对角值也为 1。非对称矩阵、重复项以及未定义的行名会被拒绝。
- `QSECTION 行名` 使用三角存储，表示 `0.5*x'Qx`。同一例的对角值应为 2，非对角值 2 只填一次。请勿将这种系数约定直接套到 `QCMATRIX`。
- 保留原始输入文件。使用 `--export expanded.ysp` 或 Python 的 `export_ysp` 检查展开后的等价模型。非线性行的写出格式为 YSP。固定格式 MPS 和 LP 中的指示约束扩展不在本项范围内。

二次目标中的交叉项可按两变量块生成加权平方切面。对于线性等式和已存在的双线性项，求解器在工作量许可时增加等式乘积推论。例如 `x+y=4` 与 `z=x*y` 蕴含 `x^2+z=4*x`。它们能帮助一些没有显式上下界的模型完成证明，无法替代业务上可以确定的紧变量界。

### 各类模型的入口

自由格式 MPS 及其 gzip 文件支持 `INDICATORS` 段的 `IF 行名 二元列名 0或1`。只有触发时才执行对应行。等式和区间分别处理两侧。导入器也支持 `SOS` 段中的 `S1`、`S2`，权重可全部省略或全部给出且互异。变量界需要足以计算有限松弛系数。模型名和行列名应保持唯一。缺失列、重复定义、不能安全放松的无界约束和不支持的非线性组合会产生读入错误。导出保存等价展开模型，可能出现额外的行和列。LP 文件中的同名扩展段不在此项支持范围内。

| 需求 | 推荐入口 | 注意事项 |
|---|---|---|
| 模型由外部软件生成 | MPS 或 LP | 先核对目标方向、列界、整数标记、常数项和名称 |
| 业务人员维护公式和数据 | `.ysp` | 可分离数据文件，使用 `check` 在求解前验证 |
| 在程序内生成大量变量或批量求解 | `yspodoptpy.YSPODModel` | 用唯一名称、完整索引表和结构化结果 |
| 连续线性模型 | 默认 `auto`，也可比较 `simplex` 和 `ipm` | 反复改界时可复用同一模型 |
| 混合整数线性模型 | 默认 `auto` | 指定时间和线程预算，记录最优性差距 |
| 连续凸二次最小化、凹二次最大化 | 默认 `auto` | 线性约束下可直接使用二次规划路径 |
| 混合整数二次目标 MIQP | `.ysp`、Python、LP、自由格式 MPS | 保留整数域，优先提供紧的上下界 |
| 二次约束 QCP、MIQCP | `.ysp`、Python、LP、自由格式 MPS | 支持等式、不等式、双边约束和交叉项 |
| 连续或混合整数非线性 NLP、MINLP | `.ysp`、Python | 仅限内置可组合函数，建议给所有非线性变量提供有限上下界 |

代数非线性功能仍处于工程预览阶段。空间分支求界的难度会随变量数、区间宽度和函数形状快速增长。代数模型不能嵌入任意黑盒回调，尚不支持用于决策变量的取整函数、多目标交换或 MPS/LP 的所有厂商扩展。集合筛选和索引在编译期计算。对于目标包含常数的模型，目标和界都在原目标尺度下。

## 3　原生 YSP 建模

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

文本应为 UTF-8，关键字不区分大小写，名称区分大小写。`#` 引出注释，含空格或特殊符号的名称使用双引号。括号内与行尾冒号后可以换行。变量默认连续、非负、无上界，负变量需明确写出 `lb`，自由变量用 `lb=-inf`。声明二元变量可使用 `type=binary`。

简单目标也可用 `sense max` 和每个变量的 `obj` 表示。使用显式 `minimize:` 或 `maximize:` 时避免同时声明非零 `obj`。区间用 `1 <= x + y <= 5`。不同项之间写明运算符，例如 `2*x`。`solve` 和 `display` 可省略，CLI 的 `solve` 子命令自动求解一次，`check` 始终只编译模型。Python 的 `read` 不会执行优化，随后调用一次 `solve()`。

### 混合整数线性规划

从 `examples/factory.ysp` 开始。三家工厂要交付 15.5 吨产品。启用一家工厂要付固定费用，开工的批次必须是整数，每批可只使用部分产能。关键决策如下。

```text
var open[i in Plants] type=binary
var batches[i in Plants] type=integer ub=limit[i]
var tons[i in Plants] type=continuous ub=capacity[i]*limit[i]
forall i in Plants:
  constraint enable[i]: batches[i] <= limit[i]*open[i]
forall i in Plants:
  constraint load[i]: tons[i] <= capacity[i]*batches[i]
forall i in Plants:
  indicator open[i] = 1: minimum[i]: tons[i] >= 1
constraint delivery: sum(i in Plants, tons[i]) = demand
minimize: sum(i in Plants,
    fixed[i]*open[i] + setup[i]*batches[i] + unit[i]*tons[i])
```

运行 `bin/yspodopt examples/factory.ysp --json`，在 Windows 上将可执行文件写成 `.\bin\yspodopt.exe`。最优方案为 A 厂开 3 批、生产 12 吨，B 厂开 2 批、生产 3.5 吨，C 厂不开工。总成本为固定费 8、批次费 13、按产量收费 19，合计 40。不能把 3.5 吨取整，否则会破坏等式。

### 用一个开关控制一组任务

在 `examples/line_start.ysp` 中，设备只有开机后才能加工任务。每项任务至多做一次，使用二元变量。下面两种建模方式给出相同的整数可行集合，任选一种即可。

```text
row enable: sum(j in Job, take[j]) <= card(Job)*start
```

```text
forall j in Job: row enable[j]: take[j] <= start
```

第二种写法在松弛问题中也能保证每个任务的取值不超过开机程度。对于含有许多这种开关的模型，求解器会在检查整数权重、变量界和行数增长后，按需将第一种形式拆分到私有模型，并在原始模型上验解。小模型无需等待自动改写，直接用第二种形式即可。例子中执行任务 2、3、4 正好用完 6 小时，收入 15，扣除 5 的开机费后收益为 10。

### 按集合限制最大负荷

可直接对非空集合求极值。例子 `examples/load_balance.ysp` 把 19 个不可拆分的任务分给 4 个班组，每组至少分到 3 个，目标是让最忙的班组尽量轻松。

```text
set Crew = {1..4}
var load[i in Crew] type=integer ub=19
row total: sum(i in Crew,load[i]) = 19
row minimum_load: min(i in Crew,load[i]) >= 3
minimize: max(i in Crew,load[i])
```

最大负荷至少为 5，因为每组最多承担 4 个任务时只能完成 16 个。分配 4、5、5、5 即达到这个界。若要缩小最忙和最闲之间的差距，可以最小化 `max(i in Crew,load[i])-min(i in Crew,load[i])`。筛选后没有入选项的集合没有最大值或最小值。可用数据条件提前处理这种情形。

Python 使用 `yspodoptpy.maximum(load[i] for i in crew)` 或 `yspodoptpy.minimum(list(load.values()))`。原有多参数写法仍可用。在方向允许时，内核把最大值上限、最小值下限和绝对值上限转换成线性约束。例如把最大值压到 t 以下等价于每个分量都不超过 t。等式、反方向和一般非线性组合保留原有表达式求解路径。结果均在原表达式上重算。

### 两班覆盖与跨期资源

`examples/shift_balance.ysp` 允许一位员工承担长班，或两位员工各承担一个短班。早班、晚班都恰好覆盖一次，每人最多承担一个短班。由 A 上早班、B 上晚班时总费用为 4，低于任一长班费用。若两个恰选一的覆盖集合有交集，而其各自独有的变量又被两个互斥组完整划分，内核可以推导两条平衡等式。只有确认二元变量、单位系数、覆盖和互斥均满足条件时才会改写。

`examples/precedence_capacity.ysp` 用 `done[i,t]` 表示任务 i 在第 t 期结束前是否完成。累计状态只能不变或从 0 变为 1。每期容量为 3，只有本期完成的任务才会消耗容量。

```text
forall i in Jobs: row retain[i]: done[i,1] <= done[i,2]
forall t in T:
  row resource[t]: sum(i in Jobs,
    size[i]*(done[i,t] - (if t > 1 then done[i,t-1] else 0))) <= 3
```

C 依赖 A 和 B，三项合计需要 5 个容量单位，第一期无法全部完成。若还要完成 D，总需求为 8，超过两期总容量 6。第一期完成 A，第二期完成 B 和 C，收益为 12。对于这类二元模型，内核会尝试推导累计容量，追踪每个决定必需的前置任务。共同前置任务只计一次。容量不足的单项会固定为零，无法共同执行的两项会加入互斥限制。若要比较预处理前后的效果，可以分别用 `--presolve auto` 和 `--presolve off` 运行，再对照目标与验解信息。

### 选做任务与时差约束

`examples/optional_jobs.ysp` 有一台机器和 4 个可用时间单位。三个任务分别耗时 2、2、3，收益为 7、5、9。选择任务 1 和 2 可以获得 12，选择任务 3 则无法再完成其他任务。前两项的先后顺序不影响最优值。

```text
forall i in Jobs, j in Jobs where i < j:
  constraint order[i,j]: before[i,j]+before[j,i] >= accept[i]+accept[j]-1
forall i in Jobs, j in Jobs where i != j:
  indicator before[i,j] = 1: finish[i,j]: start[j] >= start[i] + duration[i]
```

当两项任务都被接受时，第一行约束至少选一个先后顺序，第二行落实相应时间差。未选任务仍有一个处于声明范围内的时间值，排程输出只需查看已接受的任务。内核能对部分带整数时间差、二元条件和可选收益的模型直接检查时间冲突。如果某些选择会形成总时差为正的闭环，就可以排除这一组选择。无法识别时继续使用常规混合整数求解流程。

### 最大熵

`examples/entropy.ysp` 用 `-sum(i in I,p[i]*log(p[i]))` 表示熵，要求所有概率严格为正且和为 1。5 个等价选项的最优概率均为 0.2，最优目标为 `log(5)`。若业务允许概率为 0，请勿直接计算 `log(0)`。严格正的下界会改变原问题的可行域，应根据业务设定。

### 稀疏集合和条件

按期生成参数可写 `param price[t in T] = min(4, 1+t)`，按需查值可写 `if defined(rush[t]) then rush[t] else 0`。跨期建模时，用 `if t > 1 then stock[t-1] else 0` 把首期库存和上期结存区分开。`examples/inventory.ysp` 演示了如何在每期产能只有 3 的条件下，提前生产 1 件以满足第二期的 4 件需求。最优产量依次为 3、3、2、2，末期库存为零。

```text
model deliveries
set J = {1..2}
set Routes = {(A,1),(A,2),(B,2)}
param cost[A,1] = 3
param cost[A,2] = 4
param cost[B,2] = 1
var x[(i,j) in Routes] ub=(if i == "A" then 4 else 3)
forall market in J:
  constraint demand[market]: sum((i,j) in Routes where j == market, x[i,j]) >= 2
minimize: sum((i,j) in Routes, cost[i,j]*x[i,j])
end
```

`var x[i in I, j in J]` 生成完整笛卡尔积，`var x[(i,j) in Routes]` 仅为存在的线路生成变量。`where` 与 `if ... then ... else ...` 只用于在读入阶段即可确定的数据条件。依赖最终决策的逻辑用指示约束。`include "logistics.data"` 按当前文件所在目录解析。只应读取可信模型及其引用文件。完整语义参见同目录的 `YSP-language.md`。

数据条件可用括号分组，按 `not`、`and`、`or` 的优先级求值。`and`、`or` 会短路。若只在 `i = 2` 时提供 `stock[2]`，可写 `where i == 2 and stock[i] > 0`。若计算中包含除法，可写 `if (i != 0 and 12 / i >= 3) or i == 0 then 1 else 0`。未执行的分支仍检查语法。

### 高级特性

- `indicator b = 1: on: 2 <= x <= 8` 表示 b 为 1 时约束生效，b 须为二元变量。等式与区间按上下界分别生成约束。请提供有业务含义的紧变量界，使所需松弛系数可安全计算。
- `sos1 pick: x, y` 最多一个成员非零。`sos2 order: x:10, y:30, z:20` 最多两个非零，必须按权重升序相邻。权重须有限且互不重复，成员上下界须有限，可以为负。
- `pwl graph: bill = f(load) {(0,-2),(1,5),(2,-1)}` 使用已声明的两个变量。横坐标严格递增，端点之间精确插值，不外推。允许折线向下弯曲。纵坐标可能为负时注意 `bill` 的下界。
- 二次目标写成普通多项式，如 `minimize: 2*a^2 + a*b + b^2`。指示约束、SOS 和折线可能引入二元变量，含二次目标时自动进入混合整数求解路径。YSP 和 Python 支持有限区间内可安全松弛的二次与非线性被控行。

### 条件二次约束

`indicator enabled = 1: cap: 1 <= volume^2 <= 4` 表示仅在开关启用时对平方值施加区间限制。Python 使用 `m.add_indicator(enabled, 1, (volume**2).between(1, 4), "cap")`。Python 可用 `big_m` 给自动推导的松弛量设安全上限。

未固定的开关要求在停用时能通过变量区间证明整个被控表达式有定义、取值有限。如果 `x` 的区间跨过零，不能直接用开关保护 `1/x`。请给出符合业务的安全定义域，否则读入或建模会报错。松弛采用区间界，变量间存在关联时可能偏宽。紧界通常更有利于求解。

### 混合整数非线性实例

要提供每小时 4 个单位的产能，机器台数是整数，单机速率连续可调。总费用包括每台 2 个单位的部署费和随速率增加的指数费用。

```text
model throughput
option time_limit = 30
var machines type=integer lb=1 ub=6
var rate lb=0 ub=4
constraint throughput: machines * rate >= 4
minimize: 2*machines + exp(rate)
solve
display status, objective, bound, gap, values
```

也可以直接从 Python 构造相同模型。

```python
import yspodoptpy as ysp

m = ysp.YSPODModel("throughput")
k = m.add_var("machines", lb=1, ub=6, type="integer")
x = m.add_var("rate", lb=0, ub=4)
m.add_constraint(k*x >= 4, "throughput")
m.set_option("time_limit", 30)
r = m.minimize(2*k + ysp.exp(x))
if r.feasible and m.verify(r.values).feasible:
    print(r.status.value, r.objective, r.bound, r.gap, r.values)
```

人工复核时，固定台数 k 后最低速率就是 4/k，枚举 1 至 6 台即可。最优为 3 台、速率 4/3，目标为 `6 + exp(4/3)`。Python 的幂运算使用 `**`，YSP 文件中使用 `^`。非线性双边约束用 `m.add_constraint((x**2).between(1, 4))`。

可以使用 `m.objective_gradient({"machines": 3, "rate": 4/3})` 计算原目标对各变量的偏导数。上例在该点的结果为 2 和 `exp(4/3)`。Python 省略参数时使用当前可行解。整数变量按连续延拓求导，导数不代表增加一台设备后重新求解的成本变化。对绝对值零点、最小值或最大值的并列分支，若需要相应导数，接口会报告不可导。

在 YSP 文件中可写 `minimize: norm2(i in I, x[i])` 或 `prod(x,y,z)`。Python 使用 `yspodoptpy.norm2([x,y])` 与 `yspodoptpy.prod(x[i] for i in I)`。当需要欧氏距离时，例如 `norm2(x-3,y+1)`，直接保留各坐标的表达式有助于求解器识别锥结构。

内核还会识别形如 `4*x^2 + 9*y^2 <= t^2` 的二阶锥和 `x^2 + y^2 <= u*v` 的旋转二阶锥。半径变量应给出非负下界。如允许负值，求解器仅在符号已经确定的子区域使用相应的锥切面。可以直接使用二次约束语法，保留原公式供验解。

求解器对乘积建立线性包络，对单变量函数建立切线、弦线或区间界。局部修复只能提供候选点。每个候选点都按输入公式验解，证明所用的界来自各子区域的松弛。非线性 `OPTIMAL` 表示在数值容差内关闭了全局差距。当前非线性目标的绝对停止容差下限为 `1e-7`，相对容差沿用 `relative_gap`。未给时间与节点限制时，当前实现最多处理 50000 个空间分支节点。若无法构造有效的有限松弛、数值不稳定或超出内部工作量，可能返回 `UNKNOWN`、`ITERATION_LIMIT` 或 `MEMORY_LIMIT`。此时应保留实际可行性和界，不能把可行点声称为局部或全局最优。

## 4　CLI 与参数

```bash
./bin/yspodopt check examples/logistics.ysp --export expanded.ysp
./bin/yspodopt solve expanded.ysp --time-limit 60 --threads 8 --relative-gap 0 --absolute-gap 1e-10 --json > result.json
```

`--export` 仅写入尚不存在的 `.ysp` 路径。导出是当前求解模型的展开形式，保留目标偏移、双边约束、二次目标、匿名行和辅助变量。集合定义、注释、求解参数、显示指令与上次解不随模型导出。重新读入后要重新指定预算并求解。`--json` 输出完整向量和验解报告，`--values` 将变量值加入普通文本。

| CLI | YSP 和 Python | 值与用法 |
|---|---|---|
| `--threads` | `threads` | 非负整数，0 表示自动。精确对比建议分别显式设为 1 和 8 |
| `--time-limit` | `time_limit` | 求解时间预算，单位秒。进程启动、模型读写和验解另计 |
| `--relative-gap` | `relative_gap` | 默认 0。`0.01` 表示允许约 1% 的相对差距 |
| `--absolute-gap` | `absolute_gap` | 默认 `1e-10`，单位与原目标相同 |
| `--node-limit` | `node_limit` | 非负整数，限制分支定界节点 |
| `--seed` | `seed` | 随机种子，默认 0。并行和按时间中断可能影响复现 |
| `--presolve` | `presolve` | `auto`、`on`、`off` |
| `--method` | `method` | `auto`、`simplex`、`ipm`、`pdlp`。具体适用性取决于问题类型 |
| `--repair` | `repair` | `true` 或 `false`，控制根节点可行性修复 |
| `--competing-roots` | `competing_roots` | `true` 或 `false`，允许在现有线程池内运行互补的混合整数搜索 |

产品的 `competing_roots` 默认开启。需要显式设置至少 2 个线程、有限且不少于 3 秒的时间预算，并使用自动方法与自动预处理。只对适合的结构启动第二路搜索，例如以稀疏费用开关为主的模型、大型集合划分、含大量连接等式的宽矩阵。启动第二路会增加内存需求，线程总数仍受同一线程池限制。已有热启动、用户回调、有限节点上限等情况下保留常规流程。并行时搜索次序、返回的等价最优解和耗时可能不同。可用 `--competing-roots false` 或 `model.set_option("competing_roots", False)` 关闭。单线程仍可在自动模式下为宽矩阵选择内点法起步。

调用方设置优先于文件的 `option`。`check` 校验语法和模型构造，不能证明模型可行、目标曲率正确或模型符合业务含义。CLI 正常完成返回 0，读入、求解或验解错误返回非零。脚本应同时检查退出码和结果字段。

## 5　Python 安装与调用

Python 接口适用于 CPython 3.14 x64。安装前请确认解释器与平台匹配。需要 NumPy，离线环境请先准备对应的 NumPy 安装包。请在解压后的根目录运行，建议使用新虚拟环境。

安装包和导入名均为 `yspodoptpy`。用 `import yspodoptpy as ysp` 导入，调用 `ysp.YSPODModel()` 创建模型。

```powershell
py -3.14 -m venv .venv
$wheel = (Get-ChildItem .\wheel\yspodoptpy-*.whl).FullName
.\.venv\Scripts\python.exe -m pip install $wheel
.\.venv\Scripts\python.exe -I -c "import yspodoptpy as ysp; print(ysp.__version__)"
```

```python
from yspodoptpy import Solver, Status, VarType, YSPODModel

m = YSPODModel("production")
x = m.add_var("x", ub=10, type=VarType.INTEGER)
y = m.add_var("y", ub=8, type=VarType.INTEGER)
m.add_constraint(2*x + y <= 14, "hours")
m.set_option("threads", 1)
r = m.maximize(5*x + 4*y)
if r.status == Status.OPTIMAL and r.feasible:
    print(r.objective, r.values, r.quality)

q = m.verify({"x": 9.5, "y": 9})
assert not q.feasible and q.max_integrality_violation == 0.5

loaded = Solver().read("examples/production.mps")
r = loaded.solve()
```

`Solver` 和 `YSPODModel` 使用同一公开建模接口。`maximize()` 与 `minimize()` 不传表达式时保留当前目标并改变方向，`solve()` 采用模型已有方向。再次 `read` 成功后会替换模型并重建列和约束索引，旧变量对象不可继续用于新模型。失败时抛出异常，原模型仍保留。

```python
from yspodoptpy import YSPODModel

m = YSPODModel("shipping")
routes = m.set("routes", [("A", 1), ("A", 2), ("B", 2)])
price = m.param("price", {("A", 1): 3, ("A", 2): 4, ("B", 2): 1})
x = m.add_indexed_var("x", routes, ub=5, obj=price)
m.forall([1, 2], lambda j: m.sum([e for e in routes if e[1] == j],
                                 lambda e: x[e]) >= 2, "demand")
assert m.solve().objective == 8
```

`product` 可生成多个集合的笛卡尔积。映射参数必须覆盖全部用到的索引。`add_indicator`、`add_sos1`、`add_sos2`、`add_piecewise_linear` 与文本语义一致，Python 的 `big_m` 参数表示允许的松弛系数上限。`add_piecewise_linear` 返回纵坐标变量和插值权重。`add_quadratic_objective` 接受矩阵 Q 的一侧系数，计算 `0.5*x'Qx`，保留已有线性项与偏移。例如文本 `2*a^2 + a*b + b^2` 对应 `{(a,a): 4, (a,b): 1, (b,b): 2}`。对称的两个方向重复给值时会累加。

### 黑盒优化

目标或约束只能通过仿真和外部程序求值时，可以在 Python 中独立运行黑盒搜索。回调接收元组。以下例子搜索整数台数和连续速率，约束要求产量至少为 6。

```python
from yspodoptpy.blackbox import optimize

result = optimize(
    lambda x: 2*x[0] + x[1]**2,
    [(1, 6), (0, 4)],
    integer=(0,),
    constraints=(lambda x: 6 - x[0]*x[1],),
    method="bayes", seed=17, max_evaluations=80, time_limit=30,
)
print(result.status, result.evaluations, result.elapsed)
if result.best is not None:
    print(result.best.point, result.best.value, result.best.violation)
```

- `bounds` 必须是有限区间，支持 1 到 512 个坐标。`integer` 按从零开始的列号指定整数。`initial` 可传入合法起点。`maximize=True` 改为最大化。
- 约束统一写成函数值不超过零。默认容差为 1e-8。非有限值不参与最优候选比较，用户代码抛出的异常向调用者传播。仅运行可信回调。
- `pattern` 做坐标试探和重启。`bayes` 用 Matérn 核高斯过程的置信下界选择新点，并穿插坐标试探。`auto` 在自由坐标不超过 16 时采用后者。代理模型最多保留 80 个样本。建议固定随机种子，重复测量有噪声的目标。
- 每个不同的候选点占用一次评估预算。时间上限不会打断一次正在执行的用户函数。`callback` 接收单次观测，返回真时终止。所有观测保存在 `history`。
- `evaluation_limit`、`time_limit`、`grid_exhausted`、`stalled`、`interrupted` 分别表示用尽次数、到时、离散网格已遍历、未能产生新点或用户中断。`best` 只表示已评估且满足约束的最好观测。没有这样的点时返回 None，不能推断模型不可行。黑盒搜索不产生全局界、Gap 或最优性证明。

## 6　结果判读与上线准则

| 情况 | 如何处理 |
|---|---|
| `OPTIMAL` 且 `feasible=true` | 已在配置容差内求到最优，仍应检查 `bound`、`gap` 与 `quality` |
| `TIME_LIMIT`、`ITERATION_LIMIT`、`SOLUTION_LIMIT`、`INTERRUPTED` | 检查 `feasible`。有可行解时可作为候选方案，仍需报告界和未闭合的差距 |
| `INFEASIBLE` | 核查数据单位、上下界、固定变量、需求与容量冲突，无有效方案可供读取 |
| `UNBOUNDED` | 核查目标方向、缺失边界及成本符号，不可报告有限最优值 |
| `INFEASIBLE_OR_UNBOUNDED` | 关闭预处理复查，保留两种可能性 |
| `ERROR`、`UNKNOWN`、`EMPTY` 或非零退出码 | 保留错误文本与输入，停止自动下发 |

`objective` 是原始模型重算的目标值，`bound` 是最优值的界，`gap` 是相对差距，`seconds` 为本轮求解时间。无可用数据时 JSON 以 `null` 表示，Python 为 `None`。`quality` 中的 `max_bound_violation`、`max_integrality_violation`、`max_row_violation` 对应原始变量界、整数和约束的最大偏差，`tolerance` 是本轮验解阈值。`verify` 要提供完整列向量，包括自动生成的选择变量。检查可行性不能单独证明最优。

1. 保存原始输入、软件版本、包哈希、CPU 型号、线程数、时间限制、随机种子、参数和结果 JSON。
2. 先对小样例手算，核对模型方向、单位、约束条数和成本。特别注意固定费用、库存初值、需求守恒及变量是否应为整数。
3. 生产端请定义可接受的可行性误差、差距和业务红线。接近零的目标优先检查绝对差距。需要发布整数方案时，在取整或人工调整后重新验解。
4. 限时、没有可行解、求解失败与不可行是不同情况。没有通过验解的结果不得直接下发。重要业务需独立复算成本和业务约束，并保留可回退方案。
5. 不在多个线程中同时修改同一个模型。多任务并发要限制每个任务的线程数，避免在同一机器上超额分配 CPU。
6. 每个 Python 变量和组合表达式属于创建它的模型。两个模型中的变量即使同名、列号相同也不能混用。调用 `m.read(path)` 成功后请用 `m.var("x")` 重新取得变量，旧模型上的变量、目标和约束表达式已失效。读入失败时原模型保留。
