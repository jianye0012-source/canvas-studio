---
name: Travel reel
name_zh: 旅行短片
description: A vertical 20-40 second travel reel: arrival, places, local details and a sunset close, cut to an upbeat track with place-name captions.
description_zh: 20-40 秒竖屏旅行短片：抵达、景点、当地细节和日落收尾，跟着轻快的音乐剪，并配上地名字幕。
type: video
category: social
use_scenario: Travel accounts, tourism boards, hotel and city promos, and trip recaps for social media.
use_scenario_zh: 旅行博主、文旅宣传、酒店和城市推广，以及在社交平台分享旅行回顾。
how_to_use: Name the destination (real or invented) and the mood; add your own photos or clips to use them first.
how_to_use_zh: 说明目的地（真实或虚构都可以）和想要的感觉；有自己的照片或视频可以先放进来。
output: A shot plan, generated or reused clips, an upbeat track, place captions and a 9:16 cut.
output_zh: 镜头规划、生成或复用的片段、轻快的配乐、地名字幕和 9:16 的成片。
---
# Goal
A reel that makes someone want to go: it opens on arrival, moves through 4-6 places, slows down for one local detail and ends on a golden view.

# Before you start
- Call get_canvas and list_models. Use the user's own photos and videos first: images become clips with video nodes in mode frames, videos are used as they are.
- Ratio 9:16. Ask once with ask_user for the destination and the mood (lively, calm, romantic, adventurous) if they are missing.

# 1. Plan
- 8-12 shots: arrival (a window seat view, a train pulling in, a first step onto the street), four to six places, two close local details (food, hands at work, a shop sign), and a closing sunset or night view.
- Name every place shot after its place; those names become the captions. Put the plan in a text node named "Reel plan".

# 2. Shots
- For missing shots add image nodes, 9:16, with one shared style phrase ("travel photography, natural vivid colours, wide lens, sunny late afternoon"). Run, wait, view_nodes and rerun weak ones.
- Add a video node per still with mode frames and a moving-camera prompt: "walking forward handheld through the street", "slow drone rise over the rooftops", "pan across the market stalls". Durations of 5 seconds are enough. Run and wait.

# 3. Music
- Add an audio node with model ace-step: tags for the mood plus a tempo, for example "sunny indie pop, bright guitar, claps, carefree, 118 bpm, instrumental", settings.duration 30 (or 60 for long reels). Run and wait.

# 4. Cut on the beat
- One beat = 60 / BPM seconds. Arrival shots 4 beats each, place shots 2-4 beats, details 2 beats, the closing view 8 beats.
- Add an edit node with all clips and the music, call get_timeline, then edit_timeline with the clips in plan order; prefer the moving middle of each clip; music from 0 to the end, a fadeblack only into the last clip.
- texts: each place name over its first beat, small and near the top (y about 12); the destination name over the closing view.

# Finish
Give the tempo, the length and the places in order, and offer a 15-second version for stories.
