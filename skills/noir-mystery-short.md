---
name: Noir mystery short
name_zh: 黑色悬疑短片
description: A 60-90 second mystery told in low-key light: a detective's voice-over, eight to ten shots, one clue planted early and paid off at the end.
description_zh: 用低调光讲一个 60-90 秒的悬疑故事：侦探旁白、八到十个镜头，开头埋下的线索在结尾揭开。
type: video
category: film
use_scenario: Genre shorts, channel intros and pitch pieces that need strong mood and a clear twist.
use_scenario_zh: 类型短片、频道开场和提案样片，需要浓重的氛围和一个清楚的反转。
how_to_use: Give a one-line case (who is missing, what was stolen) and, if you like, the city and the era.
how_to_use_zh: 给一句案情（谁失踪了、什么被偷了），可以再补充城市和年代。
output: A shot script, a look node, shot images and clips, a voice-over, a music bed and a finished cut.
output_zh: 分镜脚本、风格节点、镜头图和视频、旁白、配乐和剪好的成片。
---
# Goal
A short noir mystery: a narrator walks us through a case in 8-10 shots, shows one clue early that the audience can miss, and reveals what it meant in the last shot.

# Before you start
- Call get_canvas and list_models. Use any text node or attached document as the case; otherwise take the user's one-line idea.
- Decide the city, the era and who narrates. If the user gave none, choose a rainy port city and a tired private investigator, and say so.

# 1. Story
- Write the case in four beats: the job, the search, the clue, the reveal. The clue is a concrete object (a matchbook, a stopped watch, a ring) that appears in an early shot without comment.
- create_script with title, style "low-key black-and-white noir, hard single light, deep shadows, rain-wet streets, 1940s", the characters, the scenes and 8-10 shots of 5-8 seconds. Dialogue holds the narrator's voice-over line for each shot, one or two short sentences in the user's language.
- Shot sizes: open on a wide establishing street, then mediums and close-ups; the clue gets an insert close-up; the reveal is a slow push-in.

# 2. One look for every shot
- Add a look node. From the direction catalog in list_models pick the style, palette and composition closest to noir (black and white or a cold desaturated palette, hard side light) and set them in its settings.
- Connect the look node into the script node so every shot image and video inherits it.

# 3. Assets and shots
- script_action prepare_assets, wait_nodes, view_nodes on the characters; rerun any that do not match.
- script_action generate_shots, wait_nodes, view_nodes. The clue must be clearly visible in its insert; rerun that shot with a sharper prompt if it is not.

# 4. Motion, voice, sound
- Ask with ask_user before making video: all shots or only key shots.
- script_action generate_videos and wait. script_action generate_voiceovers for the narration (a low, calm voice) and wait.
- Add an audio node with model ace-step: "slow noir jazz, muted trumpet, brushed drums, upright bass, smoky, 70 bpm, instrumental", settings.duration 120. Add an audio node with model stable-audio: "steady rain on a city street, distant traffic", settings.duration 30. Run both and wait.

# 5. Cut
- assemble_cut with the script node and the music, transition fadeblack 0.5.
- get_timeline, then edit_timeline: keep the voice-overs at the start of their shots, music at -14 dB under the voice, the rain at -20 dB looped over the street shots, a fadeblack into the reveal. Add the title as a text over the first shot.
- run_nodes on the edit node when the user asks to export.

# Finish
Name the clue and the shot where it hides, give the length and the shot count, and offer a colour version or a second case with the same detective.
