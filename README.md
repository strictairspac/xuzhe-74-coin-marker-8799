# 泉拓资料室·钱币版别校核

泉拓资料室的四名志愿者把教学用仿制样钱编成同版图录。采集员在照片上量币缘、朝向标记和两处纹样，复核员现在用透明板逐张转正，常因像素比例、翻转方向和相近纹样拿错模板。图录校稿组需要带有比对依据的复核清单。

## 业务模块

1. 图录概览
2. 币面量点
3. 版式比对
4. 编目交接

核心数据包括 教学样钱测点、版式参考图、编目复核凭证。

## 浏览器计算

以币面中心为原点，将照片上的引导点角度归零，再用币缘半径归一化两处同名纹样。将归一坐标与三种合成教学版式的固定坐标比较，以均方根距离排序。距离超限、头两名分差不足或坐标超出币缘的样图进入人工校稿。

预置方案和演示资料由 `src/domain/` 提供。记录、演算快照和交接凭证存入当前站点的浏览器存储。每次演算保存输入名称、参数和结果，已有签发记录可随结果导出 JSON。首次打开时装载样例，刷新时保留浏览器状态。

## 使用方式

```sh
docker compose up -d --build --wait
```

访问 http://localhost:18858。可在命令前添加 `FRONTEND_PORT=其他端口`。容器运行生产版静态页面，NGINX 对前端路由做回落。结束使用后执行 `docker compose down`。

本地开发使用 Node.js 22.23.4。执行 `npm ci` 和 `npm run dev`，生产构建执行 `npm run build`。

| 演示身份 | 录入记录 | 运行演算 | 签发 | 导出签发凭证 |
|---|---|---|---|---|
| 录入员 | 是 | 是 | 否 | 是 |
| 复核员 | 否 | 是 | 是 | 是 |
| 访客 | 否 | 否 | 否 | 否 |

这些身份用于离线演示流程和页面权限。同一浏览器站点上的人可通过页面切换身份，生产部署需要另行引入身份验证才能强制实施访问控制。

## 业务演练

1. 09:10 登记 H03-转拍的币面半径、朝向点和纹样位置。
2. 对照图录资料标识 H04 和 H05 为近似版式。
3. 载入初编通用容差，复核旋转后的参考纹样。
4. 切换制版严审，定位距离偏离和候选难分的样图。
5. 选出需要重测的量点，重新运行同一方案。
6. 复核员签发编目单，将结果交给图录校稿组。

## 技术栈

Vue 3.5.47, Vue Router 5.6.1, Pinia 4.1.0, Element Plus 2.14.9, Vite 8.4.1, TypeScript 6.0.3, Node.js 22.23.4, Web Storage, NGINX, Docker Compose

## 目录结构

```text
src/                         浏览器端应用
  main.ts                    挂载 Vue、Pinia、路由和 Element Plus 组件
  Shell.vue                  全局导航与演示身份切换
  router.ts                  四个业务页面的路由与默认跳转
  store.ts                   Pinia 工作区状态与更新订阅
  library.ts                 Element Plus 按钮与状态标签封装
  library-components.d.ts    全局组件的模板类型声明
  domain/                    本项目的业务数据和计算
    records.ts               「币面量点」的录入字段与初始样例
    controls.ts              「版式比对」的参数与对比方案
    analysis.ts              按币缘尺度和方向归一化定位图案并给出模板匹配分差
    templates.ts             三类合成版式参考坐标与旋转、归一化函数
  pages/                     路由页面
    Overview.vue             「图录概览」的示例图与当前进度
    Records.vue              「币面量点」的维护、检索和分组筛选
    Workbench.vue            「版式比对」的参数调整、选样与复核结果
    Handoff.vue              「编目交接」的历史、签发与凭证下载
  components/                跨页面的界面组件
    FieldInput.vue           按字段类型显示数值、文本或选项输入
    MetricsStrip.vue         显示关键指标及读数口径
    PlotPanel.vue            把计算结果绘制成条形图或几何图
    RecordEditor.vue         编辑记录与确认删除
    RecordTable.vue          显示业务明细并进入编辑
    ResultPanel.vue          组织计算结论、指标、图表与逐项发现
    ScenarioPicker.vue       切换业务预设
    SectionHead.vue          统一页面标题与操作区
  core/                      共享数据模型与本地工作流
    types.ts                 录入记录、计算结果、快照和身份类型
    workspace.ts             项目信息、路由路径、角色权限与数字显示
    state.ts                 协调记录更新、演算与交接签发
    storage.ts               站点隔离存储、样例装载与读写保护
    validation.ts            字段范围、选项和输入转换规则
    records.ts               记录查找、分组与选样
    exports.ts               创建和下载交接 JSON
  styles/                    界面样式
    base.css                 配色、字体、表单元素与通用样式
    layout.css               导航、页面栅格和响应式布局
    results.css              指标、分析图和复核结果的样式
brief.json                   场景信息、页面标题、主题色与演示流程
index.html                   Vite 应用入口文档
package.json                 运行脚本与锁定的直接依赖
package-lock.json            npm ci 使用的完整依赖锁
vite.config.ts               Vue 插件及生产构建配置
tsconfig.json                TypeScript 和 Vue 模板类型检查配置
Dockerfile                   Node.js 构建与 NGINX 静态发布
compose.yaml                 前端服务、监听端口与健康检查
nginx.conf                   静态资源缓存、健康检查和前端路由回落
.env.example                 前端端口 FRONTEND_PORT 的配置样例
```
