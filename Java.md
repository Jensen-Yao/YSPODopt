# YSPODopt Java 0.4.4 · JNI

使用 64 位 JDK 17 或更新版本。已在 Windows x64 Temurin 17 和 Ubuntu 24.04 x86-64 OpenJDK 21 验证。Windows 需要 Visual C++ 2015–2022 x64 运行库。Linux 需兼容的 glibc、libstdc++、zlib、libblas.so.3。Java 接口已直接内置于各平台标准用户包内（Windows 动态库位于 `bin/`，Linux 动态库位于 `lib/`，JAR 位于 `java/`），请保持解压后的完整目录结构。无需 Python 或外部求解器。

## 运行

解压总用户包后在包根目录执行。无参数示例应输出 OPTIMAL、47.0、x=3 和 y=8。可追加一个 .ysp、.mps 或 .lp 路径。

Windows PowerShell

    java "-Djava.library.path=bin" -cp "java\yspodopt.jar;java\demo.jar" Demo
    java "-Djava.library.path=bin" -cp "java\yspodopt.jar;java\demo.jar" Demo examples/production.ysp

Linux

    java -Djava.library.path=lib -cp java/yspodopt.jar:java/demo.jar Demo
    java -Djava.library.path=lib -cp java/yspodopt.jar:java/demo.jar Demo examples/production.ysp

## 接入应用

将 `java/yspodopt.jar` 加入 classpath，并将 `-Djava.library.path` 指向解压后的本地库绝对路径（Windows 为 `bin`，Linux 为 `lib`）。`java/demo.jar` 只供试跑。查看完整公开方法可用 `javap -public -cp java/yspodopt.jar com.yspodopt.YSPODModel`。

```java
import com.yspodopt.YSPODModel;
import static com.yspodopt.YSPODModel.*;

class Plan {
    public static void main(String[] args) {
        try (var m = new YSPODModel()) {
            int x = m.addVar("x", 0, 3, VarType.INTEGER);
            int y = m.addVar("y", 0, 8, VarType.INTEGER);
            int[] cols = {x, y};
            m.addConstraint("hours", cols, new double[]{2, 1}, -INF, 14);
            m.setObjective(Sense.MAXIMIZE, cols, new double[]{5, 4}, 0);
            m.setOption("threads", 1).setOption("time_limit", 30.0);
            Result r = m.solve();
            System.out.println(r.status());
            if (r.feasible()) {
                System.out.println(r.objective());
                System.out.println(r.values());
                System.out.println(m.verify(r.values()));
            }
        }
    }
}
```

每个模型独立持有本地资源，用 try-with-resources 释放。列号从 0 开始。约束下界和上界可以使用负无穷和正无穷。只在 feasible() 为真时使用解，只有 OPTIMAL 表示内核按当前容差判定最优。时间限制是软限制。verify 接收完整变量名到值的映射。

支持 read、write、addVar、addConstraint、addIndicator、addSOS、addPiecewiseLinear、setObjective、setQuadraticObjective、addQuadraticConstraint。二次目标按 0.5 xᵀQx 输入单个三角，二次约束按实际乘积系数。通过 read 加载内核支持的非线性 YSP 模型。支持直接构造非线性表达式、列索引热启动和同步进度回调。模型和求解范围见随附 YSP-language.md。

## 初始解、非线性表达式与中断

本版需要与包内同批构建的内核和 JNI 动态库一起部署，请勿与其他版本混用。

    try (var m = new YSPODModel()) {
        int i = m.addVar("x", 0, 3, VarType.CONTINUOUS);
        var x = m.variable(i);
        m.addNonlinearConstraint("capacity", x.pow(2), -INF, 4);
        m.setNonlinearObjective(Sense.MINIMIZE, x.exp().sub(m.constant(2).mul(x)));
        System.out.println(m.solve().objective());
    }

使用 addNonlinearIndicator(name, trigger, active, expr, lo, hi) 建模条件非线性约束。表达式按所属模型检查，读取新文件后重新创建表达式。非线性模型仍受内核的定义域、界和求解范围限制。

    m.setStart(new int[]{x, y}, new double[]{3, 8});
    var result = m.solve((seconds, nodes, incumbent, bound) -> seconds >= 30);

setStart 接受完整或部分 MIP 列和值，列索引不能重复。建模结束后再设置。进度函数在调用求解的线程同步执行，返回 true 请求中断。它依赖内核检查点，小模型可能直接完成。LP 回调的 nodes 为 -1，两项 MIP 界为 NaN。不要在回调内操作同一模型。严格时间预算请额外使用进程级监管。此接口不提供用户割或惰性约束。
