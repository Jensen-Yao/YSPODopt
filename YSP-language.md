# YSP 建模语言规范

YSPODopt 的 .ysp 文件在 C++ 读入时编译为稀疏模型。Python 的 YSPODModel 使用同一原生模型与读写器。输入是 UTF-8 文本，换行结束语句。括号内、行尾冒号后可续行。引号外的 # 开始注释。关键字忽略大小写，名称区分大小写。含空格或标点的名称用双引号，转义支持反斜杠、引号、换行、回车、制表符。include 相对当前文件解析，嵌套最多 32 层，拒绝循环。仅对可信模型使用 include。暂不接受 .ysp.gz。

模型可通过 `row`、`forall` 和 `sum` 表达覆盖、互斥、先决关系和分期资源预算。可参考 `shift_balance.ysp` 和 `precedence_capacity.ysp`。用 `min(i in Crew,load[i])` 表示最少任务量，用 `max(i in Crew,load[i])` 表示最大负荷。示例见 `load_balance.ysp`。

有界整数与连续变量可直接相乘，例如 `k * rate`。一个开关控制一组二元变量时，可用 `forall j in Job: row enable[j]: take[j] <= start`。启用后的总量限制应单独写成约束。

## 数据和索引

```text
model logistics
set F = {A,B}
set D = {1..2}
set E = {(A,1),(A,2),(B,2)}
param cost[A,1] = 3
param cost[A,2] = 4
param cost[B,2] = 1
var ship[(f,d) in E] ub=5
forall j in D:
  constraint serve[j]: sum((f,d) in E where d == j, ship[f,d]) >= 2
minimize: sum((f,d) in E, cost[f,d] * ship[f,d])
end
```

集合有序且元素唯一，元组等长。整数范围包含两端。索引列表如 i in I, j in J 表示笛卡尔积，(i,j) in E 表示稀疏元组解构。声明、forall 和 sum 共用迭代顺序，where 只选取符合条件的组合。内层索引不能重用外层绑定名。sum 在没有匹配项时为 0。缺失参数报错。数据条件支持 ==、!=、<、<=、>、>=，字符串比较用引号。if 条件 then 表达式 else 表达式 只求值被选中的分支，可用于稀疏参数。依赖决策变量的条件使用 indicator。

### 按索引生成参数

先声明标量参数，再用它定义集合和参数表。右侧可以引用已经声明的参数。在 `where` 过滤掉的组合上不计算右侧的值。

```text
param horizon = 4
set T = {1..horizon}
param rush[2] = 2
param demand[t in T] = 2 + (if defined(rush[t]) then rush[t] else 0)
param price[t in T] = min(4, 1 + t)
var stock[t in T] type=integer ub=card(T)
```

| 写法 | 含义 |
|---|---|
| `stock[t-1]` | 数值索引支持四则运算，结果必须是可精确表示的整数 |
| `stock[(horizon)]` | 显式取标量参数值作为索引。单独的 `stock[horizon]` 仍表示标签或迭代变量 |
| `defined(rush[t])` | 检查已声明参数表中是否有该键。缺失返回假，值为零仍返回真 |
| `card(T)` | 集合中元素的个数，元组按一项计 |
| `min(a,b,...)`、`max(a,b,...)` | 至少两个数值参数的最小或最大值 |
| `min(i in I where i > 0, p[i])`、`max((i,j) in E, x[i,j])` | 支持与 sum 相同的索引、元组和筛选。保留一项时取该项，求值时没有任何入选项则报错 |
| `abs(a)`、`floor(a)`、`ceil(a)` | 绝对值、向下取整、向上取整 |

`card`、`defined`、`ceil`、`floor` 在模型编译时求值，不能使用决策变量。`min`、`max` 和 `abs` 也可以作用在目标和约束的决策表达式上。集合范围左端可写整数字面量或已声明的整数参数名，右端可写整数数据表达式。索引引用不存在的前一期时可用 `if t > 1 then stock[t-1] else 0` 保护首期。

## 数学语义

每个变量默认连续，范围为 [0,+inf]，obj 默认为 0。type 可用 continuous、integer、binary、semicontinuous、semiinteger。二元变量限制在 [0,1]。目标用 minimize:、maximize: 或 sense min/max 与 objective:。显式目标和变量非零 obj 不能混写，防止覆盖。允许目标写在变量之前。支持括号、一元正负、加减、乘法、除以非零常量、平方和科学计数法。重复项按代数求和。常数计入目标偏移。线性约束可将变量写在两侧，也可写成 L <= expr <= U。严格不等式只用于数据筛选。

二次目标使用多项式系数，`x^2 + 3*x*y` 对应下三角 Hessian 的 Qxx=2、Qyx=3。Python 的 `add_quadratic_objective` 直接接收 Q，目标为 `0.5*x'Qx` 加线性项和偏移。二次约束直接用多项式系数。任一变量可单独声明为整数或二元类型。

## 代数非线性表达式

LP 和自由格式 MPS 读入器可将二次约束转为同一组代数表达式。用 `--export` 写成 YSP 后，交叉项系数为展开多项式的总系数。LP、QCMATRIX 和 QSECTION 的换算规则见操作手册第 2 节。

支持 MIQP、QCP、MIQCP、NLP、MINLP 以及有界非凸问题。一般约束和目标允许变量乘积、除法和以下函数的组合。无穷边界可能使松弛不足以证明结论，建议显式给出有限变量界。对于取值范围较小的整数参数，内核可以对每个合法整数值构造函数图像松弛。YSP 只接受内置代数表达式，仿真和外部回调请使用 Python 的 `yspodoptpy.blackbox.optimize`。

| 写法 | 定义域及含义 |
|---|---|
| `x^2`、`x^(p)`、`pow(x,p)` | `^` 后接数值或带括号的数据表达式。变量指数使用 `pow(x,p)`，底数须严格为正，展开为 `exp(log(x)*p)`。非整数常数幂要求非负底数，负幂要求非零底数 |
| `norm2(x,y,...)`、`norm2(i in I where i > 0, x[i])` | 欧氏范数，等价于各项平方和的平方根。筛选后没有元素时取 0 |
| `prod(x,y,...)`、`prod(i in I, x[i])` | 连乘积。筛选后没有元素时取 1 |
| `a/b` | 分母不能为零，建议给出与零分离的范围 |
| `sqrt(x)`、`log(x)`、`ln(x)`、`log10(x)` | 平方根要求非负，对数要求正值，log 和 ln 为自然对数 |
| `exp(x)`、`abs(x)`、`min(x,y,...)`、`max(x,y,...)` | 指数、绝对值、最小值、最大值 |
| `sin`、`cos`、`tan`、`asin`、`acos`、`atan` | 单参数，角度用弧度，反正弦及反余弦输入在 [-1,1] 内，正切避开极点 |
| `sinh`、`cosh`、`tanh` | 双曲函数 |

例如 `constraint disk: x^2 + y^2 <= 25`、`constraint output: machines * rate >= 4` 和 `minimize: 2*machines + exp(rate)`。每条普通约束允许一个等式、不等式或双边范围。指示约束也接受二次与非线性被控行，如 `indicator b = 0: cap: exp(x) <= exp(1)`。当开关可变时，必须能在关闭该行的变量范围内证明表达式处处有定义且界有限。用 `.ysp` 保存代数表达式。未支持的格式导出会报错，避免丢失模型内容。

```text
var b type=binary
var x lb=-4 ub=8
var y lb=-2 ub=5
indicator b = 0: link: -1 <= x + y <= 2
sos1 pick: x, y
sos2 ordered: x:30, y:10, b:20
pwl graph: y = f(x) {(-4,-2),(0,5),(8,1)}
```

indicator 触发值只能是 0 或 1，等式和区间逐侧生成约束。按变量界计算停用时的最大违反量，无法证明界有限就报错。SOS 权重唯一，按升序定义相邻性，省略时按声明顺序。SOS1 最多一个非零，SOS2 最多两个且相邻，成员可为负，须有有限上下界。pwl 是断点之间的精确线段图，横坐标严格递增，禁止外推，可含负值和非凸折线。x、y 为已声明变量。后端通过选择变量及线性约束编译这些构造。

## 程序、选项和返回值

```text
model trial
option threads = 1
option time_limit = 30
option relative_gap = 0
var quantity type=integer ub=5
maximize: quantity
solve
display status, objective, bound, gap, seconds, values
end
```

每个文件在展开引用后是一个求解单元。数据声明按出现顺序解析，再编译列、约束和目标。每个 `option` 键、`model` 和显式目标只可声明一次，`sense` 与目标方向必须一致。变量和约束的最终名称也必须唯一。`solve` 可省略，至多一次。使用 `display` 需要先写 `solve`，之后只允许显示和结束语句。`end` 可以省略，出现后不能再跟其他语句。数据条件支持 `not`、`and`、`or`，按此优先级组合比较。被跳过的条件分支仍检查语法。算术括号按通常的优先级求值，`-x^2` 表示 `-(x^2)`。

条件允许用括号分组。`and` 和 `or` 从左向右短路求值。例如 `i != 0 and 12 / i >= 3` 在 `i` 为零时跳过除法。`i != 2 or stock[i] > 0` 只会读取 `stock[2]`。未求值的部分仍须符合语法。算术括号与逻辑分组可以合用，例如 `not ((i+1)*2 > 6 or i == 0)`。

配置名称为 `threads`、`time_limit`、`relative_gap`、`absolute_gap`、`node_limit`、`seed`、`method`、`presolve`、`repair` 和 `competing_roots`。例如 `option competing_roots = true`。该选项允许求解器对适配的混合整数模型在同一线程池内启动互补搜索。要求显式指定至少两个线程、有限且不少于三秒的时间上限、自动方法和自动预处理。文件内配置只控制计算。调用方显式设置优先。命令行的 `check` 验证模型和选项，不求解。命令行直接传入模型或使用 `solve` 会求解一次。程序接口中 `read()` 编译模型并保存选项，`solve()` 返回结构化结果。JSON 输出始终含完整字段，未取得可行解时没有可用的目标值和向量。`display` 只选择 CLI 普通文本的显示字段。

## 语法速查

下列规则描述核心语法。竖线表示多选一，方括号表示可选部分，花括号表示可重复部分。带引号的标记是源文件中的字面符号。

```text
program   = {statement} ["solve" {display}] ["end"]
statement = model | include | option | set | param | variable | objective | row
model     = "model" name
include   = "include" path
option    = "option" key "=" value
set       = "set" name "=" "{" item {"," item} "}"
item      = label | (integer | parameterName) ".." data | "(" label {"," label} ")"
param     = "param" (reference | name "[" domain "]") "=" data
domain    = binding {"," binding} ["where" condition]
condition = clause {"or" clause}
clause    = predicate {"and" predicate}
predicate = {"not"} ("(" condition ")" | operand compare operand | "defined" "(" reference ")")
compare   = "==" | "=" | "!=" | "<=" | ">=" | "<" | ">"
operand   = data | quotedLabel | symbolicIndex
binding   = (index | "(" index {"," index} ")") "in" setName
reference = name ["[" key {"," key} "]"]
key       = label | index | integerData
variable  = "var" name ["[" domain "]"] {attribute "=" value}
objective = "sense" ("min" | "max") | ("minimize" | "maximize" | "objective") ":" expr
row       = "forall" domain ":" row | "constraint" reference ":" relation
          | "indicator" reference "=" data ":" reference ":" relation
          | ("sos1" | "sos2") reference ":" member {"," member}
          | "pwl" reference ":" reference "=" "f" "(" reference ")" "{" point {"," point} "}"
relation  = expr ("<=" | ">=" | "=" | "==") expr
          | data "<=" expr "<=" data | data ">=" expr ">=" data
member    = reference [":" data]
point     = "(" data "," data ")"
expr      = product {("+" | "-") product}
product   = factor {("*" | "/") factor}
factor    = {"+" | "-"} atom ["^" ["+" | "-"] (number | "(" data ")")]
atom      = number | reference | "(" expr ")" | "sum" "(" domain "," expr ")"
          | "if" condition "then" expr "else" expr
          | "card" "(" setName ")" | ("floor" | "ceil") "(" data ")"
          | ("min" | "max") "(" expr "," expr {"," expr} ")"
          | "pow" "(" expr "," expr ")" | unaryFunction "(" expr ")"
display   = "display" field {"," field}
```

`data` 表示编译时必须能计算为数值的表达式。`integerData` 还要求数值为绝对值不超过 9007199254740991 的整数。索引标签不能含逗号和方括号。`inf`、`-inf` 仅表示边界。受支持的兼容简写包括 `row`、`con`、`variable`、`bin`、`int`、`cont`、`cost`、`lower`、`upper`。单条约束也可写 `constraint limit[i in I]: ...`。引用路径含空格时要加引号，建议使用 `/` 作分隔符。

## 交换和验收

导出 .ysp 保存已展开的当前模型，包括匿名和辅助行、列、方向、偏移、Hessian 和双边界。集合、注释、include 结构和求解状态不属于交换格式。模型重读后要重新求解。导入失败必须报告源文件和位置。数值采用双精度，数学可行性和最优性受求解选项容差约束。
