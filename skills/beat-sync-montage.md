---
name: Beat-synced montage
name_zh: 卡点混剪
description: Cut existing clips (or freshly generated ones) to a music track made with ACE-Step, every cut landing on the beat.
description_zh: 用 ACE-Step 生成配乐，把画布上的素材或新生成的片段按节拍剪成卡点混剪。
type: video
category: mv
use_scenario: Highlight reels, travel and product montages and music-driven shorts where every cut should hit the beat.
use_scenario_zh: 精彩集锦、旅行或产品混剪、音乐驱动的短视频，每个剪辑点都要踩在节拍上。
how_to_use: Keep the clips you want on the canvas (or describe what to generate) and say the music style, tempo and length.
how_to_use_zh: 把要用的片段放在画布上（或描述要生成什么），再说明音乐风格、节奏和时长。
output: A music track and a montage timeline whose cuts land on the beat, ready to export.
output_zh: 一段配乐和剪辑点落在节拍上的混剪时间线，可直接导出。
---
# Goal
A 15-60 second montage where every cut lands on a beat of the music, built from the user's footage plus a track made with ACE-Step.

# Before you start
- Call get_canvas. The footage is the selected or attached video nodes; if there are none, use all finished video nodes on the canvas.
- If there is no footage at all, offer with ask_user to generate 6-10 short clips from the user's theme first (image nodes, then video nodes with mode frames), and continue once they are done.
- Decide the mood, the length and the tempo from the request. Typical tempos: chill 80-95 BPM, pop and travel 110-128 BPM, sport and action 140-160 BPM.

# 1. Music
- Add an audio node with model ace-step. Its prompt is a comma-separated tag list: genre, instruments, mood, the tempo written as "<N> bpm", and "instrumental" unless the user wants vocals. Example: "upbeat electronic pop, punchy drums, bright synth, energetic, 124 bpm, instrumental".
- settings.duration: the smallest of 10, 30, 60, 120 that covers the target length. Leave settings.lyrics empty for an instrumental; for a song write lyrics with [verse] and [chorus] tags.
- Run it and wait. Remember the tempo you asked for; it is your beat grid.

# 2. Beat grid
- One beat lasts 60 / BPM seconds (124 bpm = 0.484 s). One bar is 4 beats.
- Cut lengths must be whole multiples of a beat. Use 2 bars for an intro or establishing shot, 1 bar for normal shots, 2 beats or 1 beat for the fast section near the climax. Never go below 0.5 s, the timeline minimum.
- Start the first cut at 0 and keep a running total so every cut point is beat × an integer. Round every number to 3 decimals.
- ACE-Step usually holds the tempo but may drift or start late. If the user later says the cuts feel off, shift the music with its in point instead of changing every clip.

# 3. Pick moments
- Add an edit node with all footage clips and the music node as inputs, then call get_timeline for the exact source durations.
- Use view_nodes on the footage to choose good moments: motion peaks, reveals, faces, impacts. Put the strongest images on the strongest beats (the first beat of a bar and the drop).
- A source can be used several times with different in points. Prefer the middle of a clip over its first half second, which is often static.
- speed 1.5-2 adds energy to slow footage; 0.5-0.75 makes a slow-motion accent on a big moment. Remember that speed changes how much source time a cut consumes: out - in = cut length × speed.

# 4. Timeline
- edit_timeline with the clips in order, each {source, in, out, speed}; no transitions except an optional fadeblack on the final clip.
- audio: one entry for the music node, start 0, in 0, out = the total montage length, volume_db 0. Mute nothing else unless the footage has its own sound worth keeping, in which case add that video as a second audio entry at -12 dB.
- Optionally add a title in texts over the first bar and a closing line over the last bar.
- Check get_timeline: the total length must equal the sum of the cuts and should not run past the music.
- run_nodes on the edit node to export, wait, then focus on it.

# Finish
Tell the user the tempo, the bar structure you used (for example "8 bars: 2 slow, 4 normal, 2 fast"), the total length, and how to tweak it: drag clips in the timeline editor or ask for a different tempo.
