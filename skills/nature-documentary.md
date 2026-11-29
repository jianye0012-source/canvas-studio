---
name: Nature documentary scene
name_zh: 自然纪录片段落
description: A 45-90 second wildlife or landscape segment with sweeping wides, intimate close details, calm narration and natural ambience.
description_zh: 45-90 秒的自然纪录片段落：开阔的远景、贴近的细节、沉稳的解说和自然环境声。
type: video
category: film
use_scenario: Nature and science channels, travel pieces and calm background films about a place, an animal or a season.
use_scenario_zh: 自然科普频道、旅行内容，以及关于一个地方、一种动物或一个季节的舒缓短片。
how_to_use: Name the subject (an animal, a habitat, a season) and the length; add facts you want included.
how_to_use_zh: 说明主角（一种动物、一个栖息地或一个季节）和时长，想放进去的知识点也可以一起给。
output: A narration script, establishing and detail shots, clips, voice-over, ambience, music and a finished cut.
output_zh: 解说稿、远景和细节镜头、视频片段、旁白、环境声、配乐和剪好的成片。
---
# Goal
A documentary segment that moves from the big picture to one small story: where we are, who lives here, one moment of tension or wonder, and a quiet close.

# Before you start
- Call get_canvas and list_models. Use attached notes or a text node as the facts; check that facts you add are general and safe to state.
- Ask once with ask_user if the subject or length is unclear (offer 45 s / 60 s / 90 s). Default ratio 16:9.

# 1. Narration and shot plan
- Write 6-10 narration lines, each 4-8 seconds when spoken. Line one places us ("At the edge of the northern forest..."), the middle follows one animal or event, the last line pulls back out.
- Under each line write its picture. Alternate scale: an aerial or very wide landscape, then a medium of the subject, then a macro detail (fur, a dew drop, a footprint). Avoid people unless the user wants them.
- Put the plan in a text node named "Narration" with numbered lines.

# 2. Look
- Repeat the same style words in every image prompt: "nature documentary photography, long telephoto lens, natural light, shallow depth of field, fine detail". Golden hour or overcast light, never studio light.
- For wides, ask for an atmospheric haze and a low sun; for macros, a soft background blur.

# 3. Images and motion
- One image node per line, all 16:9, named "Shot 1", "Shot 2" ... Run all and wait; view_nodes and rerun any where the animal's anatomy or the habitat looks wrong.
- One video node per image (settings mode frames). Motion prompts stay slow: "slow aerial drift forward", "locked-off long lens, the animal moves through frame", "macro slider move a few centimetres". Duration covers the line. Run and wait.

# 4. Sound
- One audio node per line with model kokoro, prompt = the line; pick a calm voice for the narration language and keep it for all lines.
- An audio node with model stable-audio for the habitat's ambience ("wind in pine trees, distant birdsong, a creek"), settings.duration 30.
- An audio node with model ace-step: "gentle orchestral documentary score, strings, soft piano, 70 bpm, instrumental", settings.duration matching the cut. Run all and wait.

# 5. Cut
- Add an edit node with every clip and audio node as inputs and call get_timeline.
- edit_timeline: one clip per line, out = the voice length plus 0.5 s; voices on the audio track at the start of their clips; ambience under everything at -18 dB; music at -16 dB, rising only over the closing wide. Hard cuts inside the story; afterwards use add_transition with type dissolve (1 s) into the second clip and into the closing wide.
- Add subtitles with the narration only if the user asks.

# Finish
Give the length, the narration, and which shots would benefit most from a second take.
