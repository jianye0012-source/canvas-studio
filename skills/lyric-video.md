---
name: Lyric video
name_zh: 歌词视频
description: Write or take a song, generate it with ACE-Step, and set each lyric line on screen in time over moving backgrounds.
description_zh: 写一首歌或用现成歌词，用 ACE-Step 生成歌曲，再把每句歌词按时间放在动态背景上。
type: video
category: mv
use_scenario: Song releases, karaoke-style clips, poem and lyric posts, and music teasers.
use_scenario_zh: 歌曲发布、卡拉 OK 风格的片段、诗歌和歌词分享，以及音乐预告。
how_to_use: Paste lyrics or describe the song you want (theme, genre, mood, language), and the look of the backgrounds.
how_to_use_zh: 粘贴歌词，或描述想要的歌（主题、曲风、情绪、语言），再说明背景画面的风格。
output: Lyrics, a generated song, looping background clips per section and a timeline with every line timed as text.
output_zh: 歌词、生成的歌曲、每个段落的循环背景片段，以及每句歌词都对好时间的时间线。
---
# Goal
A lyric video where each line appears as it is sung, over backgrounds that change with the song's sections.

# Before you start
- Call get_canvas and list_models. Use pasted or attached lyrics as they are; otherwise write them: two verses, a chorus sung twice and an optional bridge, short lines that are easy to read.
- Keep the lyrics in a text node named "Lyrics" with [verse], [chorus] and [bridge] tags.

# 1. Song
- Add an audio node with model ace-step. Prompt: genre, instruments, mood and a tempo, for example "dreamy synth pop, soft female vocals, warm pads, 96 bpm". settings.lyrics = the tagged lyrics, settings.duration 120 (or 60 for a short song). Run and wait.
- You cannot hear the result: ask the user to play it, and offer to regenerate with another seed or tempo if it sounds wrong.

# 2. Line timing
- One beat = 60 / BPM s, one bar = 4 beats. Assume each line takes 2 bars unless it is very short (1 bar) or long (4 bars), the intro lasts 4 bars before the first line, and there is a 2-bar gap between sections.
- Build the list of lines with start and end times from that grid and show it to the user as a table; they can correct times after hearing the song.

# 3. Backgrounds
- One background per section (intro, verse, chorus, bridge, outro) so the video changes when the music does. Image nodes, 16:9 (or 9:16 for vertical), with one shared style phrase and a section-specific scene, for example verse "a city at blue hour seen from a rooftop", chorus "the same city lit by fireworks".
- A video node per image with mode frames and a slow, loopable motion ("slow drift with light particles floating"). Run and wait.

# 4. Timeline
- Add an edit node with the background clips and the song, call get_timeline.
- edit_timeline: clips laid out to cover each section (repeat a clip with a new in point if a section is longer than its clip), the song as audio from 0, and every lyric line in texts with its start and end, centred (y about 55), with a fade animation. Chorus lines can be larger than verse lines.
- Hard cuts on section changes, a fadeblack at the end.

# Finish
Give the tempo, the section map and the length, and tell the user how to nudge line timings in the timeline editor.
