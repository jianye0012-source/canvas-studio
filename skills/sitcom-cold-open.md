---
name: Sitcom cold open
name_zh: 情景喜剧冷开场
description: A 40-60 second comedy scene before the titles: one location, a simple setup, three escalating beats and a button line.
description_zh: 片头前 40-60 秒的喜剧小场景：一个地点、一个简单的起因、三次升级的笑点和一句收尾包袱。
type: video
category: drama
use_scenario: Comedy series pilots, character introductions and short sketches for social media.
use_scenario_zh: 喜剧剧集的试播开场、人物亮相和社交平台上的小品短剧。
how_to_use: Describe the place and the characters, or just a situation ("the office fridge goes missing").
how_to_use_zh: 描述地点和人物，或者只给一个情境（比如"办公室的冰箱不见了"）。
output: A short script with dialogue, consistent characters, coverage shots, voiced lines and a cut timed for laughs.
output_zh: 带对白的短剧本、统一的角色、多机位镜头、配好音的台词，以及按笑点节奏剪好的片段。
---
# Goal
A cold open that works on its own: the audience understands the situation in five seconds, laughs at least three times and wants the episode to continue.

# Before you start
- Call get_canvas and list_models. Keep the cast to two or three characters and one bright, familiar location (a kitchen, an office, a shop counter).
- If the user only gave a situation, invent the characters with one clear trait each (the know-it-all, the one who panics, the one who never notices) and show them before going on.

# 1. Script
- Structure: setup (who wants what), three beats that each make the problem worse, then a button: a short line or reaction that ends the scene, followed by a hard cut to black for the titles.
- create_script with style "bright evenly lit sitcom set, saturated colours, eye-level camera, multi-camera look", aspect ratio 16:9, the characters, the location and 8-12 shots of 3-6 seconds.
- Coverage: a wide of the room for the setup and the button, medium two-shots for the exchange, singles for punch lines, and a reaction shot after each punch line. Dialogue lines stay short; one joke per line.

# 2. Characters and shots
- Reuse matching subjects from the library if there are any (subjects action list, ask with ask_user).
- script_action prepare_assets, wait, check the characters with view_nodes.
- script_action generate_shots, wait, view_nodes. The faces must read clearly in the reaction shots; rerun the ones where they do not.

# 3. Motion and voices
- Ask with ask_user before making video. Then script_action generate_videos and generate_voiceovers, waiting for each. Give each character a distinct voice.

# 4. Timing the laughs
- assemble_cut with the script node, no transition.
- get_timeline, then edit_timeline: cut into each reaction shot right after the line it answers ends, and hold the reaction about one second; trim any pause before a punch line to under 0.3 s. The button shot holds 1.5 s, then the cut ends.
- Add subtitles for every line. End on black; the series titles come after the cold open.
- Optionally add an audio node with model ace-step for a 5-second sting ("bright sitcom guitar sting, slap bass, upbeat, instrumental", settings.duration 10) placed at the very end.

# Finish
Quote the three beats and the button line, give the length, and offer a second version with a different button.
