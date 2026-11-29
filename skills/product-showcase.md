---
name: Product showcase
name_zh: 产品展示
description: Turn a product photo into a clean packshot, styled hero scenes, motion clips and a short showcase video with music.
description_zh: 把一张产品图做成干净的白底图、场景大片和动态片段，再配乐剪成产品展示短片。
type: video
category: ads
use_scenario: Product pages, launches and brand posts that need polished visuals from a single product photo.
use_scenario_zh: 商品详情页、新品发布和品牌宣传，只用一张产品图就要做出精致的视觉素材。
how_to_use: Put a product photo on the canvas and describe the brand tone, scenes you like and the video length.
how_to_use_zh: 在画布上放一张产品图，说明品牌调性、喜欢的场景和视频时长。
output: A clean packshot, styled hero scenes, motion clips and a short showcase video with music.
output_zh: 白底产品图、场景大片、动态片段和配乐的产品展示短片。
---
# Goal
A 15-30 second product video plus a set of stills: packshot, detail and lifestyle images, all showing the exact same product.

# Before you start
- Call get_canvas. The product must come from a selected or attached image; if there is none, ask the user to upload one (or describe it so you can generate it).
- Find out the product's selling points and the brand mood (premium, playful, natural, tech). Infer them from the image and request when you can; ask once with ask_user if not.

# 1. Clean product
- apply_tool cutout on the product photo, then upscale {factor 2} if it is small or soft.
- apply_tool scene product_setting_sheet on the clean product for a multi-view reference. Wait for both.

# 2. Stills
Add image nodes, all with the clean product as input. Describe the product exactly (shape, colours, label text) in every prompt:
- Packshot: centered on a seamless backdrop in a brand colour, soft studio light, ratio 1:1.
- Detail: macro close-up of the material or the key feature, shallow depth of field.
- Hero: the product on a styled surface that fits the mood (marble and gold for premium, bright pastel props for playful, wood and leaves for natural, dark glass and neon rim light for tech).
- Lifestyle: the product in use in a real setting, with a person's hands only.
Use 16:9 for the video stills (or 9:16 for vertical social). Run all, wait, view_nodes and rerun any where the product shape or label is wrong. replace_text can fix a wrong label word.

# 3. Motion
- For each still add a video node with that image as input, settings mode frames, duration 5. Motion prompts: slow 360 orbit around the product; macro slide across the surface; push-in with a light sweep; hands lifting the product. Keep the camera smooth; no fast cuts inside a clip.
- Run and wait.

# 4. Music and cut
- Add an audio node with model ace-step: tags that match the mood plus "instrumental" and a tempo (for example "minimal luxury ambient, soft piano, warm pads, 90 bpm, instrumental"), settings.duration 30. Run and wait.
- Add an edit node with the clips and the music, call get_timeline, then edit_timeline: hero first, then detail, lifestyle, and the packshot last. Cut lengths of 2 bars of the tempo (8 beats × 60 / BPM s), fade transitions of 0.5 s between clips and a fadeblack into the last one; the music runs from 0 to the end of the last clip.
- texts: the product name over the first clip and one selling point per middle clip (y about 80), each short.
- run_nodes on the edit node, wait, focus on it.

# Finish
List the stills and the final video, and suggest two alternative moods the user could try.
