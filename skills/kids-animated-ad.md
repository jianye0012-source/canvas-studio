---
name: Animated ad for kids' products
name_zh: 儿童产品动画广告
description: A cheerful 15-30 second animated spot with a mascot, bright storybook colours, a sung or spoken jingle and the product shown clearly.
description_zh: 15-30 秒欢快的动画广告：一个吉祥物、明亮的绘本色彩、唱出来或念出来的广告词，产品清楚亮相。
type: video
category: anime
use_scenario: Toys, children's books, snacks, learning apps and family events that need a friendly animated spot.
use_scenario_zh: 玩具、童书、零食、学习应用和亲子活动，需要一支亲切的动画广告。
how_to_use: Describe or attach the product, say who it is for (age), and suggest a mascot if you have one in mind.
how_to_use_zh: 描述或附上产品，说明面向几岁的孩子，心里有吉祥物形象的话也可以说。
output: A mascot design sheet, storybook shots, gentle animated clips, a short jingle and a finished cut with the product name.
output_zh: 吉祥物设定图、绘本风格镜头、轻柔的动画片段、一段短小的广告歌，以及带产品名的成片。
---
# Goal
A friendly mini story: the mascot has a small problem, the product helps, everyone is happy, and the product name is the last thing on screen.

# Before you start
- Call get_canvas and list_models. The product comes from an attached image or a description; it must stay recognisable in every product shot.
- Keep everything gentle: no scary moments, no fast flashing, no small parts shown in a child's mouth. Tone and words suit the stated age.

# 1. Mascot
- Design one mascot (an animal or a friendly object) with a simple silhouette and two or three flat colours. Add an image node, full body, front view, plain background, ratio 3:4; run, wait, let the user pick with ask_user.
- apply_tool scene character_turnaround_3view on the chosen mascot and save it with subjects action save.

# 2. Story and shots
- Four beats over 5-7 shots: the mascot's small problem, discovering the product, using it with a happy result, the product with its name.
- Every image prompt repeats one style phrase, for example "children's picture book illustration, soft rounded shapes, bright pastel colours, gentle paper texture". Link the mascot image into each shot with the mascot and the product image into each shot with the product.
- Run, wait, view_nodes; rerun any where the mascot changes or the product is unclear.

# 3. Motion
- A video node per shot with mode frames and gentle motion: "the mascot bounces happily", "slow push-in on the product as sparkles appear", "soft parallax drift". Run and wait.

# 4. Jingle
- Write a four-line jingle that names the product once in the last line. Add an audio node with model ace-step, prompt "cheerful children's song, ukulele, xylophone, hand claps, happy, 120 bpm", settings.lyrics with the four lines under [verse], settings.duration 30. Run and wait.
- If singing sounds off, make it instrumental and speak the lines with a kokoro voice instead.

# 5. Cut
- Add an edit node with the clips and the jingle, call get_timeline, then edit_timeline: shots of 2 bars each at the jingle's tempo, the product shot last and held 3 s. texts: the product name over the last shot in a rounded friendly font, for example style {fontFamily "ZCOOL KuaiLe", fontSize 110} with animation {type spring-up}.

# Finish
Show the mascot name and the jingle, give the length, and offer a version without music for silent autoplay.
