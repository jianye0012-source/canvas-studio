---
name: Horror short
name_zh: 恐怖短片
description: A 45-90 second scare built on suspense: a normal place, a small wrong detail, a long quiet build and one shock.
description_zh: 45-90 秒靠悬念取胜的恐怖短片：普通的地方、一个不对劲的小细节、漫长安静的铺垫和一次惊吓。
type: video
category: drama
use_scenario: Horror and creepypasta channels, seasonal content and genre experiments.
use_scenario_zh: 恐怖和怪谈频道、节日主题内容，以及类型片练习。
how_to_use: Give a place and what is wrong with it ("the neighbour's lights turn on at 3 a.m."), or just a mood.
how_to_use_zh: 给一个地点和它哪里不对劲（比如"邻居家的灯总在凌晨三点亮起"），或者只给一种氛围。
output: A script built around one rule, shots, slow clips, an ambience track, sound effects and a cut paced for tension.
output_zh: 围绕一条规则写成的剧本、镜头图、缓慢的视频片段、环境音、音效，以及按紧张感剪好的成片。
---
# Goal
Fear from anticipation: the audience notices something wrong before the character does, waits for it, and gets one clean shock near the end.

# Before you start
- Call get_canvas and list_models. Keep it to one character and one place; the threat stays mostly unseen.
- Avoid gore unless the user asks; suggest instead of showing.

# 1. Story
- Define one rule of the threat (it only moves when you blink, it copies your last words, it is always one room behind). Plant it in the first third.
- create_script with style "low-key horror cinematography, cold blue moonlight and one warm practical lamp, deep shadows, film grain", the character, the place and 8-12 shots of 4-8 seconds. Little dialogue; sounds and silence carry the scene.
- Build: wide and still shots that hold too long, then a slow push toward a doorway or a dark corner, a false scare (a cat, a kettle), a quiet beat, then the real shock as a short, close shot, and a final image that shows the rule still at work.

# 2. Assets and shots
- script_action prepare_assets, wait, view_nodes. Then script_action generate_shots, wait, view_nodes; darkness must still keep the subject readable. Rerun shots that are muddy.

# 3. Motion and sound
- Ask with ask_user before making video. script_action generate_videos and wait; prompts stay slow ("very slow push-in, nothing moves, then a shadow passes behind the door").
- An audio node with model ace-step: "dark ambient drone, low strings, distant metallic creaks, unsettling, 60 bpm, instrumental", settings.duration 120.
- Audio nodes with model stable-audio, settings.duration 5: "floorboard creak", "door slowly opening", "sharp orchestral stinger hit". Run all and wait.

# 4. Cut
- assemble_cut with the script node and the drone, no transitions.
- get_timeline, then edit_timeline: hold the early wides 1-2 s longer than feels comfortable, place the creak and the door on their shots at -8 dB, split the drone into two audio entries that leave one second of silence right before the shock, and put the stinger at 0 dB on the shock cut. The shock shot lasts under one second; the final image holds 3 s, then fadeblack.

# Finish
State the rule, where it is planted and where it pays off, and offer a quieter or a stronger ending.
