"use strict";
const id = key => document.getElementById(key);
let en = false;
const labels = Array.from(document.querySelectorAll("[data-en]"), node => [node, node.textContent]);
id("language").onclick = () => {
  en = !en;
  document.documentElement.lang = en ? "en" : "zh-CN";
  document.title = en ? "YSPODopt · Mathematical optimization solver" : "YSPODopt · 数学优化求解器";
  id("language").lang = en ? "zh-CN" : "en";
  id("language").textContent = en ? "中文" : "English";
  labels.forEach(([node, zh]) => node.textContent = en ? node.dataset.en : zh);
  render();
};

function platform(linux) {
  const exe = linux ? "./bin/yspodopt" : ".\\bin\\yspodopt.exe";
  id("linux").setAttribute("aria-pressed", String(linux));
  id("win").setAttribute("aria-pressed", String(!linux));
  id("shell").textContent = id("pyshell").textContent = linux ? "Bash" : "PowerShell";
  id("command").textContent = exe + " --version\n" + exe + " examples/production.ysp --threads 1 --json";
  id("install").textContent = linux ?
    `python3.12 -m venv .venv
.venv/bin/python -m pip install wheel/yspodoptpy-*.whl
.venv/bin/python -I -c "import yspodoptpy as ysp; print(ysp.__version__)"` :
    String.raw`py -3.14 -m venv .venv
$wheel = (Get-ChildItem .\wheel\yspodoptpy-*.whl).FullName
.\.venv\Scripts\python.exe -m pip install $wheel
.\.venv\Scripts\python.exe -I -c "import yspodoptpy as ysp; print(ysp.__version__)"`;
}
id("linux").onclick = () => platform(true);
id("win").onclick = () => platform(false);
platform(navigator.platform.startsWith("Linux"));

for (const button of document.querySelectorAll("[data-copy]")) {
  button.onclick = async () => {
    const block = id(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(block.textContent);
      button.textContent = en ? "Copied" : "已复制";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(block);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = en ? "Selected, copy manually" : "已选中，请手动复制";
    }
    setTimeout(() => button.textContent = en ? "Copy" : "复制", 2000);
  };
}

// An orthographic projection of the finite feasible set in production.ysp.
function render() {
  const limit = Number(id("hours").value);
  id("count").textContent = limit;
  const plans = [];
  for (let x = 0; x <= 10; x++) {
    for (let y = 0; y <= 8; y++) {
      if (2*x + y <= limit) plans.push({x,y,profit:5*x + 4*y});
    }
  }
  const best = plans.reduce((a,b) => a.profit > b.profit ? a : b);
  const project = (x,y) => [255 + 25*(x-y), 100 + 12*(x+y)];
  let svg = "";
  const path = (d, fill, stroke="none") => {
    svg += `<path d="${d}" fill="${fill}" stroke="${stroke}"/>`;
  };
  const label = (x,y,t,size=16,color="#406091") => {
    svg += `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="600" text-anchor="middle">${t}</text>`;
  };
  for (let x = -0.5; x <= 10.5; x++) {
    path(`M${project(x,-.5)} L${project(x,8.5)}`, "none", "#adcaed");
  }
  for (let y = -0.5; y <= 8.5; y++) {
    path(`M${project(-.5,y)} L${project(10.5,y)}`, "none", "#adcaed");
  }
  label(164,317,"x",21);
  label(411,317,"y",21);
  for(let i=0;i<=10;i+=2) {
    label(...project(i,9.35),i);
    if(i<=8) label(...project(11.35,i),i);
  }
  // Draw in depth order. The top of every bar represents its objective.
  plans.sort((a,b) => a.x + a.y - b.x - b.y);
  for (const plan of plans) {
    const [u,v] = project(plan.x,plan.y);
    const h = 2.12*plan.profit;
    const [left,right,top] = plan === best ? ["#ef7418","#c24a0c","#ffb94f"] :
      [`hsl(220 89% ${67-h*.13}%)`,`hsl(225 82% ${53-h*.1}%)`,`hsl(212 100% ${82-h*.11}%)`];
    svg += `<g transform="translate(${u} ${v-h})" stroke="#e3f3ff" stroke-width=".8" stroke-linejoin="round">`;
    svg += `<path d="M-22 0l22 10.56v${h}l-22 -10.56z" fill="${left}"/>
      <path d="M22 0l-22 10.56v${h}l22 -10.56z" fill="${right}"/>
      <path d="M-22 0 0 -10.56 22 0 0 10.56z" fill="${top}"/></g>`;
  }
  const [u,v] = project(best.x,best.y);
  const z = v - 2.12*best.profit;
  const pos = Math.max(113,u);
  path(`M${u} ${z} V${z-22} L${pos} ${z-44}`, "none", "#a54300");
  svg += `<circle cx="${u}" cy="${z}" r="4" fill="#a54300"/>
    <rect x="${pos-110}" y="${z-85}" width="220" height="44" rx="11" fill="#112b55"/>`;
  const result = (en ? "Profit " : "收益 ") + best.profit + "   ·   x = " + best.x + "   y = " + best.y;
  label(pos,z-56,result,18,"white");
  id("plot").innerHTML = svg;
  id("hours").setAttribute("aria-valuetext", limit + (en ? " hours, " : " 工时，") + result);
}
id("hours").oninput = render;
id("reset").onclick = () => { id("hours").value = 14; render(); };
render();
