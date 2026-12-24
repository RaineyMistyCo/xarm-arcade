# xArm Arcade

[在线游玩](https://raineymistyco.github.io/xarm-arcade/) · [English](#english)

用 xArm6 机械臂玩 90 秒限时投球。按住吸住黄球，向右上方挥动，在机械臂还在移动时松开，让球飞进光环。点右上角的 **中文** 切换语言，点 **?** 查看玩法。

### 玩法与计分

- 按住后，虚线会显示预计弹道。停稳再松开，球会直接落下。每次投球后机械臂会自动装球。
- 每次命中得 100 分乘以当前倍率。连续命中会提升下一球的倍率，最高 5 倍。投失后倍率回到 1 倍。
- 每命中 3 次升一级。光环会移动、缩小，瞄准辅助也会减弱。每逢第 5 个光环是双倍分数的金环。
- 时间到后可以再来一局。浏览器允许时，最高分会保存在本机的 localStorage 中。

### 操作

| 输入 | 操作 |
| --- | --- |
| 鼠标或触屏 | 在场地任意位置按住吸球，拖动控制肩部和肘部，松开投球 |
| W / S 或 ↑ / ↓ | 转动肩部 J2 |
| A / D 或 ← / → | 转动肘部 J3 |
| Q / E 或滚轮 | 转动手腕 J5 |
| 空格或 Shift | 按住开启磁铁，松开投球 |
| P 或 Esc · R · M | 暂停或继续 · 重新开始 · 静音或恢复 |

键盘第一球可以试试按住空格，短按 S + D，在挥动途中松开空格。

### 本地运行与致谢

直接打开 `index.html`，或在项目目录执行 `python3 -m http.server 3000`，然后访问 http://localhost:3000/ 。无需构建或外部依赖。音效由 Web Audio 生成。

机械臂运动学、STL 投影数据、小球物理和投掷速度采样来自 [xArm6 Motor Sweep Simulator 2D](https://github.com/RaineyMisty/xarm6-motor-sweep-simulator2d)。[MIT 许可证](./LICENSE)，Copyright (c) 2026 RaineyMisty。Press Start 2P 字体使用 [SIL OFL 1.1](./fonts/OFL.txt) 许可。

## English

[Play xArm Arcade](https://raineymistyco.github.io/xarm-arcade/)

A 90-second throwing game with a planar xArm6 robot. Hold to grab the yellow ball, swing up and right, then release while the arm is moving to send the ball through the ring. Use **?** for help or the language button to switch between English and Chinese.

### Scoring

- The dotted line previews the shot while you hold the ball. Stop before releasing and the ball drops straight down. The arm reloads automatically.
- Each hit earns 100 points times the current multiplier. Consecutive hits increase the next shot's multiplier up to ×5. A miss resets it to ×1.
- Level up every three hits. Rings start moving and shrink as aim assistance decreases. Every fifth ring is gold and pays double.
- Play again when the clock runs out. Your best score stays in this browser when localStorage is available.

### Controls

| Input | Action |
| --- | --- |
| Mouse or touch | Hold anywhere in the arena to grab, drag to steer the shoulder and elbow, release to throw |
| W / S or ↑ / ↓ | Rotate shoulder J2 |
| A / D or ← / → | Rotate elbow J3 |
| Q / E or wheel | Rotate wrist J5 |
| Space or Shift | Hold the magnet on, release to throw |
| P or Esc · R · M | Pause or resume · Restart · Toggle sound |

For a first keyboard shot, hold Space, press S + D together briefly and release Space mid-swing.

### Run locally and credits

Open `index.html` directly or run `python3 -m http.server 3000` here and visit http://localhost:3000/ . The site uses relative paths, classic scripts and Web Audio. No build step or external dependencies are needed.

The kinematics, STL-derived support points, ball physics and throw sampler come from [xArm6 Motor Sweep Simulator 2D](https://github.com/RaineyMisty/xarm6-motor-sweep-simulator2d). [MIT license](./LICENSE), Copyright (c) 2026 RaineyMisty. The bundled Press Start 2P font is licensed under [SIL OFL 1.1](./fonts/OFL.txt).
