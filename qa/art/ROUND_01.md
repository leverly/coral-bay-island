# 五岛模型修整与实拍记录

本轮沿用[五岛实景评审](../../五岛实景评审.md)中的首页插画、场景主题和路线，重点检查近景结构、接触关系和正常步行距离下的辨识度。以下为开发自查，未经过独立美术验收。

[打开五岛实拍对照](../../shots/model-review/index.html)可拖动分界线，也可以切换整张画面。选择「步行视角」检查出生点，选择「竖屏开场」查看窄屏构图。

| 岛屿与首页参考 | 原画面的问题 | 修改及同机位验证 | 项目中实拍 |
| --- | --- | --- | --- |
| [珊瑚湾](../../public/home/coral.webp) | [艇身像充气筏](../../shots/model-review/before/coral-model.jpg)，[闸机前人物比例失衡](../../shots/model-review/before/coral-spawn.jpg) | [重塑船壳与驾驶姿态](../../shots/model-review/after/coral-model.jpg)，重排发车位，按波高摆放浮标和格旗。 [入口游客与售票亭](../../shots/model-review/after/coral-spawn.jpg)增加服饰、柜台和分体关节。 | [摩托艇驾驶](../../shots/model-review/play/coral.jpg) |
| [翡翠峡谷雨林](../../public/home/emerald.webp) | [瀑布两侧是大片平整立面](../../shots/model-review/before/emerald-model.jpg) | [按流速和噪声区分水帘、泡沫与透水处](../../shots/model-review/after/emerald-model.jpg)，补上岩台和垂藤。[吊桥](../../shots/model-review/after/emerald-spawn.jpg)补绳结、紧固件和木板细节。 | [飞瀑绳降](../../shots/model-review/play/emerald.jpg) |
| [云阙古洲](../../public/home/cloudveil.webp) | [桥拱缺少砌筑层次，栏杆缺少细部](../../shots/model-review/before/cloudveil-model.jpg) | [以楔石做出拱券](../../shots/model-review/after/cloudveil-model.jpg)，补压顶、栏板、灯笼与驳岸系船环。持伞游客保留独立的挥手动作。 | [灯河摇橹](../../shots/model-review/play/cloudveil.jpg) |
| [星梦浮岛](../../public/home/dream.webp) | [窗体外凸，光环穿过正门立面](../../shots/model-review/before/dream-model.jpg) | [重建尖拱、塔檐、彩窗和门楣](../../shots/model-review/after/dream-model.jpg)，将光环移到城台下。浮鲸斑纹随皮肤形变，鞍具补包边和缠带。 | [浮鲸巡游](../../shots/model-review/play/dream.jpg) |
| [霓虹环礁](../../public/home/neon.webp) | [车身缺少独立驾驶室、车门和连接结构](../../shots/model-review/before/neon-model.jpg) | [首尾两车反向放样，中间车独立转向](../../shots/model-review/after/neon-model.jpg)。加入客舱窗、通风栅、贯通道、导轨与分层窗灯。 | [磁浮环道](../../shots/model-review/play/neon.jpg) |

## 验证方法

- 两组对照图均使用同一版取景逻辑。选岛后跳过开场，等待地表材质加载。开场取第 0 秒，步行取出生点，特写机位见 [island-views.py](../../scripts/island-views.py)。中英文界面切换对比、完整胜负录像和连续帧率未覆盖。
- 画布取图采用 Chromium 软件 WebGL，横屏 960 × 540，竖屏 390 × 844。禁用自适应分辨率和 GTAO，阴影贴图 1024 × 1024。前后使用同样设置。车船、游客和波浪可能处于不同动画帧。
- 项目进行中的图片单独截取，保留游戏界面，并开启 GTAO 和辉光。使用 [island-check.py](../../scripts/island-check.py) 的项目入场逻辑和预设操作，按 1/30 秒推进模拟后绘制高画质帧。截图仅用于检查视线和模型位置。
- [模型专项测试](../../tests/modelDetail.test.mjs)覆盖放样端盖、眼睛遮挡、鞋底落地、发车间距、起跑线水位和车厢朝向。沿赛道取 1,500 个横截面，分别检查驾驶区的两侧和中心，共 4,500 个采样点。以四组波同时落到最低点计算，采样处各留出至少 20 厘米水深。

在项目根目录构建后，通过本地静态服务器运行验证。

```sh
npm test
npm run build
python3 -m http.server 5189 --bind 127.0.0.1 --directory dist
```

在另一个终端运行下面的命令。取图与交互验证使用 Python Playwright 和 Chromium。

```sh
python3 scripts/island-views.py http://127.0.0.1:5189/ /tmp/island-models --models
python3 scripts/island-check.py http://127.0.0.1:5189/ /tmp/island-check --logic
```

## 发售前仍需验证

人物保留风格化五官和简化手型，远景植被使用交错叶片，部分次要道具仍沿用原模型。珊瑚湾已减少重复绘制，开场包含阴影时仍需约 3,200 次绘制。其他四岛的开场三角形数有所上升，云阙古洲增幅最大。对照页中的调用次数不能推算出设备帧率。尚需在目标手机和桌面显卡上检查长时间游玩、运行内存、持续帧率及快速转向时的锯齿，并由独立评审确认美术质量。
