---
name: Short drama from a story
name_zh: 故事成短剧
description: Adapt a story into a shot-by-shot script, build consistent characters and scenes, then generate shots, clips, voices and a first cut.
description_zh: 把一个故事改编成分镜脚本，生成统一的角色和场景，再出分镜图、视频、配音并粗剪成片。
type: video
category: drama
use_scenario: Short dramas, web series episodes and story shorts adapted from a novel, a script or a one-line idea.
use_scenario_zh: 由小说、剧本或一句话创意改编的短剧、网剧单集和剧情短片。
how_to_use: Paste or attach the story, or give a one-line idea, plus any genre, style and length you have in mind.
how_to_use_zh: 粘贴或附上故事，或给一句话创意，再补充想要的题材、风格和时长。
output: A shot-by-shot script, consistent characters and scenes, storyboard images, clips, voices and a rough cut.
output_zh: 分镜脚本、统一的角色与场景、分镜图、视频片段、配音和粗剪成片。
---
# Goal
Take a story (pasted text, an attached document, a connected text node or a one-line idea) through the whole pipeline to a rough cut of a short drama episode.

# Before you start
- Call get_canvas and find the story. If it is only an idea, write a short story first (setup, conflict, turn, payoff) and show it before going on.
- Agree on the scope. Default: one episode of 6-12 shots and 40-90 seconds. If the user asked for a long story, adapt only the first episode and offer to continue.
- If the user's message contains script settings (genre, audience, style, structure), follow them.

# 1. Script
- Write the shot list yourself and call create_script with title, style (one sentence of visual style used for every image), characters, scenes and shots.
- Characters: id, name and a description of what can be seen: age, face, hair, build, clothing. Keep it identical everywhere; this is what keeps them consistent.
- Scenes: id, name, environment, time of day, light.
- Shots: number, duration (5, 8 or 10), plot, shot_size, camera, lighting, emotion, dialogue (the spoken line or narration, in the user's language), audio, characters (ids), image_prompt (English, first frame, names the characters' looks) and video_prompt (English, action and camera move).
- Vary shot sizes: open wide, move closer as tension rises, use close-ups for emotional beats. Every shot needs one clear action.
- Hook in the first 3 seconds; end on a reveal or a cliffhanger.

# 2. Assets
- If the subject library already has matching characters (subjects action list), mention them and ask with ask_user whether to reuse them.
- script_action prepare_assets on the script node, then wait_nodes on the returned ids. view_nodes on the characters; rerun any that do not match their description before going on, since every shot depends on them.

# 3. Shots
- script_action generate_shots, then wait_nodes on the returned ids (keep calling it; several images take a few minutes).
- view_nodes on the shots. Fix weak ones with update_node (adjust the prompt) and run_nodes again. Check that the same character looks the same across shots.

# 4. Motion and voice
- Ask with ask_user before generating video, since it is the slow part: all shots, only key shots, or stop here.
- script_action generate_videos, wait. script_action generate_voiceovers for the dialogue, wait.

# 5. Rough cut
- Add an edit node with all shot videos and voice clips as inputs and call get_timeline.
- edit_timeline: clips in shot order, each trimmed to its shot duration; put every voice clip at the start of its shot on the audio track; add the dialogue as subtitles with matching times. Hard cuts, with a fadeblack only into the last shot.
- run_nodes on the edit node and wait, then focus on it.

# Finish
Summarise: title, number of shots, length, what still needs attention (shots to regenerate, missing voices). Offer to write the next episode.
