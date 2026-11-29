---
name: Interview with cutaways
name_zh: 采访加画面
description: Turn talking-head footage into a finished interview piece: a clean answer, cutaway shots over the jumps, a name strap and subtitles.
description_zh: 把口播或采访素材做成完整的采访片段：整理成干净的回答，在跳剪处盖上空镜画面，加人名条和字幕。
type: video
category: social
use_scenario: Founder stories, testimonials, expert explainers, podcasts clipped for social media.
use_scenario_zh: 创始人故事、用户证言、专家讲解，以及剪给社交平台的播客片段。
how_to_use: Put the interview video on the canvas, and give the speaker's name and role and the target length.
how_to_use_zh: 把采访视频放到画布上，说明受访者的名字、身份和目标时长。
output: A tidied answer on the main track, generated cutaways laid over the cuts, a name strap, subtitles and the cut.
output_zh: 主轨上整理好的回答、盖在剪辑点上的生成空镜、人名条、字幕和成片。
---
# Goal
An interview that looks produced: the speaker's best answer in order, jump cuts hidden under cutaway shots that show what they talk about, and the speaker introduced on screen.

# Before you start
- Call get_canvas and list_models. The interview is the selected or attached video node. If the speaker's name or role is unknown, ask once with ask_user.
- analyze_video on the interview to get its length and shots.

# 1. Clean answer
- Add an edit node with the interview as input and call get_timeline.
- Watch the frames with view_nodes and decide the keep ranges: the speech in spoken order without long pauses, filler words, false starts or repeated takes. Aim for the target length.
- edit_timeline with those ranges as main-track clips, hard cuts, the interview's own sound kept.

# 2. Cutaways
- List the cut points between clips and the topics spoken around them. Each cut gets one cutaway of 2-4 seconds that starts about 1 s before the cut.
- For each, add an image node that shows the topic (the workshop, the product in use, a city street, hands at work), 16:9 to match the interview, with one shared style phrase such as "documentary B-roll, natural light, shallow depth of field". Run, wait, view_nodes.
- Add a video node per image with mode frames and a gentle move ("slow slide to the right", "slow push-in"). Run and wait.

# 3. Timeline
- edit_timeline again with the same clips plus overlays: each cutaway on track 1 at its start time, full frame and muted, so the speaker's voice keeps running underneath.
- texts: a name strap in the first 5 seconds with the name and role on two lines, for example style {fontSize 44, background "#000000", backgroundOpacity 70, x 26, y 82, width 40} with animation {type slide-right}.
- add_subtitles with the spoken words of each kept clip, timed to the timeline.

# Finish
Give the final length, how much was cut, the cutaway topics and any spots where a cut is still visible.
