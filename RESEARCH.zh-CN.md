# YSPODopt 研究接口使用指南

适用于 0.4.4 的 Python 包。安装前请核对文件摘要并使用单独虚拟环境。该接口处理普通 LP 和 MILP，按需运行。常规的 `model.solve()` 不会自动执行研究算法。

## 快速运行

```python
from yspodoptpy import YSPODModel, VarType, Sense
from yspodoptpy.research import Proposal, study

m = YSPODModel(sense=Sense.MAXIMIZE)
x = m.add_var("x", type=VarType.BINARY, obj=7)
y = m.add_var("y", type=VarType.BINARY, obj=4)
m.add_constraint(2*x + 2*y <= 3)
r = study(m, seconds=2, surrogate=True,
          strategies={"proposal": lambda snapshot, remaining: Proposal(point=(1, 0))})
print(r.objective, r.bound, r.closed, r.primal_source, r.dual_source, r.bound_method)
if not r.closed:
    print(m.solve())
```

最优目标为 7。线性松弛允许第二个变量取 0.5，目标升至 9。组合界可以排除同时选择两项，证明上界为 7。若要重放外部价格，可关闭内置松弛，传入 `Proposal(point=(1, 0), prices=(2,))`。可以按业务需要独立维护提供候选点的启发式策略。

## 四种结果如何使用

| 结果 | 含义 |
|---|---|
| point 与 objective | 原模型可行向量及按载入系数精确计算的目标。未找到时为 None |
| prices 与 bound | 用行价格重新推导的有效界。最大化给出上界，最小化给出下界。无限端点无法支撑时可能为 None |
| closed | 原始目标和有效界严格相等。仅适用于这次快照，不能替代其他版本模型的结论 |
| elapsed 与 expired | 包括快照、外部策略、松弛和复核的耗时，以及是否超出协作式预算 |

`snapshot(m)` 返回载入后的原始矩阵快照。列按原始索引排列，含辅助变量。每列用 (行索引, 系数) 表示。请使用同一模型同一顺序提供候选向量和价格。不能直接使用预处理或搜索节点的局部价格。研究期间不要修改模型。程序结束时重取快照比对，并且保留原求解器的状态和选项。

## 证据和预算

1. 可信的本地 Python 策略接收不可变数据和剩余秒数。它可以只给出点或行价格，也可两者都给。每个提案分别检查。不同策略的结果可以组合。原始向量通过精确行检查后，还要经过原生 verify。
2. 默认用独立引擎副本放松整性，保留准备和验算的时间。价格 p 仅决定如何组合行。使用恒等式 cᵀx = pᵀAx + (c − Aᵀp)ᵀx，依据每个系数的符号选取相应区间端点。非零残差再小也不能忽略。适用时按整数成本最大公约数和目标偏移收紧界。
3. `surrogate=True` 可处理最多 512 个二元列且成本为整数的模型。价格有理化后重新计算单行松弛，用变量补集消去负权重。将非负权重和容量按同一比例向下取整，任意原可行点在松弛中仍然可行。动态规划最多使用 8193 个容量状态。其最优值可用于证明界，所得向量必须重新验证全部原始约束后才能使用。
4. 所有精确计算均以读入的 binary64 数值为准，无法恢复建模时被舍入或被解析器忽略的信息。整数和连续混合的一般模型可以使用线性证据。暂不接受多目标、非线性、二次、半连续、半整数和已缩放矩阵。不能据界缺失宣称无界，也不能据找不到可行解宣称不可行。

默认规模限制为行数、列数和非零数之和不超过 250000。当前验证器以 Python 有理数为主，不适用于直接在线审计百万列模型。该限制不作用于正常 C++ 求解。策略与应用同进程同步执行，不提供代码隔离或强制超时。不会自动下载或运行大模型生成的程序，也不会改写内核的全局界、最优状态或搜索树。对不可信研究代码应使用外部隔离进程，只接收数值结果。超过预算时检查 expired 和实际耗时。
