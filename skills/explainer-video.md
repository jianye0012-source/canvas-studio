---
name: Explainer video
name_zh: 讲解视频
description: Faceless commentary video from a topic or article: narration script, voice-over, one visual per line, subtitles and a final cut.
description_zh: 根据主题或文章做无人出镜的讲解视频：写解说词、配音、逐句配画面、加字幕并剪成成片。
type: video
category: social
use_scenario: Knowledge, news and commentary videos for social media without anyone on camera.
use_scenario_zh: 面向社交媒体的知识科普、资讯解读和评论类视频，无需真人出镜。
how_to_use: Give a topic, paste an article or attach a document, and say the target length and voice.
how_to_use_zh: 给出主题、粘贴文章或附上文档，并说明目标时长和配音风格。
output: A narration script, voice-over, one visual per line, subtitles and an edited final video.
output_zh: 解说词、配音、逐句对应的画面、字幕以及剪好的成片。
---
# Goal
Turn a topic, an article or a set of notes into a 30-90 second faceless explainer: a narrator speaks over a sequence of visuals with burned-in subtitles.

# Before you start
- Call get_canvas. Use any text node, attached document or selected nodes as the source material.
- If the topic, the target length or the language is unclear, ask once with ask_user (offer 30 s / 60 s / 90 s and the narration language). Otherwise decide yourself.
- Call list_models to see which image, video and speech models are installed.

# 1. Narration script
- Write the narration as 6-12 short segments. One segment is one sentence or two short ones, about 4-8 seconds when spoken (roughly 3 words or 5 Chinese characters per second).
- Open with a hook in the first segment (a question, a surprising fact or a promise), end with a one-line takeaway.
- For every segment also write a visual: what the viewer sees while it is spoken. Prefer concrete scenes, objects, diagrams-as-illustrations and metaphors over people talking to the camera.
- Put the whole plan in one text node named "Narration" so the user can review it, with the segments numbered and the visual under each line.

# 2. Look
- Pick one visual style for the whole video and repeat the same style words in every image prompt (for example "flat vector illustration, soft pastel palette" or "cinematic documentary photo, natural light").
- Default ratio 16:9; use 9:16 if the user mentions shorts, reels, TikTok or Douyin.

# 3. Visuals
- For every segment add an image node with an English prompt built from its visual plus the style words, all with the same ratio. Place them in a row and name them "Segment 1", "Segment 2" ...
- run_nodes on all of them, then wait_nodes until done. Check a few with view_nodes; rerun any that are off-topic or break the style.
- The edit timeline only takes video clips, so bring every still to life: add a video node per segment with its image as input (settings mode frames) and a calm motion prompt such as "slow push-in, subtle parallax, gentle light movement". Pick the shortest duration from list_models that covers the spoken line. Run them all and wait; video takes minutes per clip, so keep calling wait_nodes.

# 4. Voice-over
- For every segment add an audio node with model kokoro whose prompt is exactly the spoken line. Choose a voice that matches the language (zf_/zm_ voices for Chinese, af_/am_ for American English, bf_/bm_ for British). Keep the same voice for all segments.
- Run them and wait. Separate clips per segment let you time each visual to its line.

# 5. Edit
- Add one edit node with all segment videos and voice clips as inputs, then call get_timeline to read the exact duration of every voice clip.
- edit_timeline: one main-track clip per segment in order, using that segment's video, in = 0 and out = the segment's voice duration plus 0.3 s of breathing room. If a line runs longer than its video, slow the clip down with speed (down to 0.5 still looks natural for calm shots). Place each voice clip on the audio track at the start time of its clip.
- Add subtitles: one entry per segment with the spoken line, start and end matching its clip.
- Use short fade transitions (0.3 s) only between topic changes; hard cuts elsewhere.
- run_nodes on the edit node to export and wait for it, then focus on it.

# Finish
Reply with the narration, the number of segments, the total length and the final node. Mention which segments the user may want to regenerate.
