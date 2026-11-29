---
name: Food commercial
name_zh: 美食广告
description: A 15-30 second appetite spot: macro textures, steam and pours in slow motion, a hero plate and the brand line.
description_zh: 15-30 秒勾人食欲的广告：微距质感、慢动作的热气和浇淋、主角菜品和品牌标语。
type: video
category: ads
use_scenario: Restaurant menus, food delivery listings, recipe channels and packaged food launches.
use_scenario_zh: 餐厅菜单、外卖平台、菜谱频道和包装食品新品发布。
how_to_use: Name the dish or product, attach a photo if you have one, and give the brand name and one line about it.
how_to_use_zh: 说明菜品或产品，有照片可以附上，再给出品牌名和一句介绍。
output: Ingredient and hero stills, slow-motion clips, a music bed, sound effects and a cut with the brand line.
output_zh: 食材和主角菜品图、慢动作片段、配乐、音效，以及带品牌标语的成片。
---
# Goal
Make the viewer hungry in under 30 seconds: raw ingredients, the moment of cooking, the finished dish at its best, then the name.

# Before you start
- Call get_canvas and list_models. If there is a product or dish photo, it is the reference for every hero shot; otherwise describe the dish in detail (colours, garnish, plate, portion) and keep that sentence identical everywhere.
- Ratio 9:16 for delivery apps and social, 16:9 for screens; ask once if unclear.

# 1. Shot list (6-8 shots)
- Ingredients: two macro shots (a knife through a tomato, flour falling through light).
- Action: one or two moments with motion (oil hitting a hot pan, sauce poured over the dish, cheese pulling).
- Hero: the finished dish at a three-quarter angle, then a top-down shot.
- Brand: the dish with the packaging or the restaurant sign, space left for the brand line.

# 2. Look
- Every prompt carries the same food-photography words: "food commercial photography, dark slate surface, warm backlight with rim highlights, rising steam, glistening textures, shallow depth of field". Change the surface and light only if the brand calls for a bright, fresh look.
- If there is a reference photo, link it into every hero shot and ask to keep the dish exactly as in the reference.

# 3. Images and motion
- Add the image nodes, run, wait, view_nodes. Rerun any where the food looks plastic, the portion changes or the garnish moves.
- Add a video node per still with mode frames. Prompts describe one slow physical action: "steam curls up slowly", "the sauce pours in a thick ribbon", "slow macro slide across the crust". Run and wait.

# 4. Sound
- An audio node with model ace-step: "warm acoustic groove, light percussion, plucked guitar, appetising, 105 bpm, instrumental", settings.duration 30.
- Two or three audio nodes with model stable-audio, settings.duration 5: "sizzling oil in a hot pan", "crisp bite into fresh bread", "liquid pouring into a glass". Run all and wait.

# 5. Cut
- Add an edit node with the clips and the audio, then get_timeline.
- edit_timeline: ingredients 1.5-2 s each, action clips at speed 0.5 for a slow-motion feel (out - in = cut length × 0.5), hero shots 3 s, the brand shot last at 3-4 s. Place each sound effect on the clip it belongs to at -6 dB; music at -12 dB from 0 to the end.
- texts: the brand line over the last clip (y about 80) and the dish name over the hero shot, short and bold.

# Finish
List the shots, the length and the brand line, and suggest one alternative mood (bright and fresh, or dark and indulgent).
