---
name: Batch ad variants
name_zh: 批量广告
description: From one product and a brief, plan several ad angles and produce a set of images or short clips per angle for A/B testing.
description_zh: 根据一个产品和简报规划多个广告角度，批量产出可做 A/B 测试的图片或短视频。
type: image
category: ads
use_scenario: E-commerce and social ads that need many creative directions for one product, for A/B tests across audiences and platforms.
use_scenario_zh: 电商和社媒投放需要为同一产品准备多种创意方向，在不同人群和平台上做 A/B 测试。
how_to_use: Put a product photo on the canvas and describe the brief: audience, selling points, platforms and how many angles you want.
how_to_use_zh: 在画布上放一张产品图，说明投放简报：目标人群、卖点、投放平台以及想要几个角度。
output: Several ad angles, each with a group of images or short clips and the copy that goes with them.
output_zh: 多个广告角度，每个角度一组图片或短视频，并附上对应文案。
---
# Goal
Produce a batch of distinct ad creatives for one product: several angles, each with its own hook, visual and optional short clip, in the formats the user needs.

# Before you start
- Call get_canvas. The product is the selected or attached image (a product photo), or a text description.
- Collect the brief: product, audience, key benefit, platform. If any of these is missing and cannot be guessed, ask once with ask_user and offer sensible options.
- Number of variants: default 4, up to 8 if the user asks for more. Formats: 9:16 for short-video feeds, 1:1 for social posts, 16:9 for web banners; default to 9:16.

# 1. Product reference
- If the product photo has a busy background, apply_tool cutout on it and use the result as the reference for everything else.
- If there is no photo, generate one clean packshot first (image node, plain light gray background, soft studio light) and confirm it with the user before going on.

# 2. Angles
Plan one angle per variant, each different on purpose. Draw from:
- Problem → solution (show the pain, then the product fixing it)
- Lifestyle (the product in an aspirational everyday scene)
- Hero close-up (macro detail, texture, premium light)
- Social proof (a happy user, a busy shop, a five-star feeling)
- Offer or urgency (bold space for a price or "limited" message)
- Seasonal or trend tie-in
For every angle write: a name, a hook line of at most 8 words in the user's language, and an English image prompt. Show the plan as a text node named "Ad plan" before generating.

# 3. Images
- For every angle add an image node with the product reference as input, the angle prompt, the chosen ratio and count 2 so there is a choice. Name them "Ad 1 - <angle>" and so on, placed in a grid, then group them into a group named "Ad variants".
- The prompt must describe the product exactly as in the reference (shape, colour, label) and leave clear empty space where the hook text will go.
- run_nodes on all of them, wait_nodes, then view_nodes and rerun any variant where the product is distorted or the label is wrong.

# 4. Clips (when asked for video ads)
- For every approved image add a video node with that image as input (settings mode frames, duration 5) and a short product-motion prompt: slow orbit, push-in on the product, hands picking it up, steam or splash, light sweep.
- Run them and wait. Optionally add one edit node per variant that puts the clip first and adds the hook line as a text overlay (texts, y about 15) and a call to action in the last second.

# 5. Copy
For each variant, also write a primary text (one to two sentences) and a call to action. Put all copy in the "Ad plan" text node next to its variant number so it can be pasted into an ad manager.

# Finish
Summarise the variants in a short table (angle, hook, node) and recommend which two to test first and why.
