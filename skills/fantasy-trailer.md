---
name: Fantasy trailer
name_zh: 奇幻预告片
description: A 30-60 second trailer for a world that does not exist yet: vast establishing shots, the hero, the threat, rising music and a title card.
description_zh: 为一个还不存在的世界做 30-60 秒预告：壮阔的世界远景、主角、威胁、逐渐推高的音乐和片名卡。
type: video
category: film
use_scenario: Pitching a fantasy story, a game world or a book series, and teasing a project before it is made.
use_scenario_zh: 推介奇幻故事、游戏世界或系列小说，在项目完成之前先放出预告。
how_to_use: Describe the world, the hero and the danger in a few sentences, and give the title.
how_to_use_zh: 用几句话说明世界观、主角和危险，并给出片名。
output: A trailer plan, consistent hero and world images, clips, a building score, title texts and the cut.
output_zh: 预告片方案、统一的主角和世界画面、视频片段、逐渐推高的配乐、片名文字和剪好的预告。
---
# Goal
A trailer in three movements: wonder (the world), threat (what endangers it), and resolve (the hero stands up), ending on the title.

# Before you start
- Call get_canvas and list_models. Collect the world, the hero, the threat and the title; ask once with ask_user for anything missing, offering choices.
- Ratio 21:9 or 16:9 for a cinematic feel unless the user wants vertical.

# 1. Plan
- 10-14 shots. Wonder: 3-4 slow, wide, bright shots of landscapes and creatures. Threat: 3-4 darker shots, a shadow over the land, the enemy half seen. Resolve: 3-4 quick shots of the hero preparing, a final heroic image, then black.
- Write two or three short title cards for between the movements ("One world." / "One last guardian.") and the final title. Put the plan in a text node named "Trailer plan".

# 2. The hero
- Make the hero once and reuse them: an image node with a full-body front view on a plain background, then apply_tool scene character_turnaround_3view on it. Save it with subjects action save so it stays consistent.
- Link the hero image as input into every shot that shows the hero, and repeat the same appearance sentence in those prompts.

# 3. Shots and motion
- Add an image node per shot with one style phrase repeated in all of them (for example "epic fantasy concept art, painterly realism, volumetric light, atmospheric depth"). Run, wait, view_nodes; rerun any that break the style.
- A video node per image with mode frames. Wonder shots: slow aerial drifts and crane moves. Threat shots: slow push-ins, shadows moving. Resolve shots: faster moves, a low-angle push on the hero. Run and wait.

# 4. Score
- Add an audio node with model ace-step: "epic orchestral trailer music, low strings, war drums, choir, builds from quiet to huge, 100 bpm, instrumental", settings.duration 60. Add an audio node with model stable-audio for one deep impact hit ("cinematic boom impact with long tail"), settings.duration 5. Run and wait.

# 5. Cut
- Add an edit node with all clips and the audio, then get_timeline.
- edit_timeline: wonder clips 3-4 s each, threat clips 2-3 s, resolve clips 1-1.5 s, the final hero shot 4 s. Use a fadeblack transition (0.6 s) into the first clip of each movement and put that movement's title card in texts over its first 1.5 s; put the impact hit on the cut to the final hero shot and the main title over the last 3 s. Music runs from 0 to the end.
- Title style: large, centred and letter-spaced, for example style {fontFamily "Noto Serif SC", fontSize 120, letterSpacing 12, y 50} with animation {type blur-in}.

# Finish
Give the length, the title card lines and the three movements, and offer a 15-second teaser cut from the same clips.
