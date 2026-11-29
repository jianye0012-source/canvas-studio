---
name: Character consistency sheet
name_zh: 角色一致性设定
description: Design a character once and build a full reference set (setting sheet, turnaround, face views, expressions) saved to the subject library.
description_zh: 设计一个角色并做出完整参考：设定图、三视图、面部转面、表情，保存到主体库供后续统一使用。
type: image
category: anime
use_scenario: Series, comics and short dramas where the same character must look identical in every shot.
use_scenario_zh: 系列内容、漫画和短剧中，同一个角色在每个镜头里都要保持一致。
how_to_use: Describe the character (look, age, outfit, style) or attach a reference image.
how_to_use_zh: 描述角色的外貌、年龄、服装和画风，或附上一张参考图。
output: A setting sheet, a three-view turnaround, face angles and an expression sheet, saved to the subject library.
output_zh: 角色设定图、三视图、面部多角度和表情表，并保存到主体库。
---
# Goal
A locked-down character the user can reuse in any shot: one master image plus a set of reference sheets, saved to the subject library.

# Before you start
- Call get_canvas. The starting point is a selected or attached image of the character, or a text description.
- If there is only a vague idea, write a design brief first: name, age, build, face, hair, outfit with colours and materials, one signature detail (an accessory, a scar, a colour accent) and the visual style. Show it as a text node named "<name> design".

# 1. Master image
- If there is no image yet, add an image node: full body, front view, neutral pose, plain light gray background, even soft light, ratio 3:4, count 4. The prompt repeats the brief word for word plus the style.
- Run and wait, then view_nodes and let the user choose with ask_user (one option per result). Keep the chosen one as the master; delete the others only if the user agrees.
- If the master has a busy background, apply_tool cutout on it.

# 2. Reference sheets
Apply these to the master with apply_tool, each creating a linked node:
- scene character_setting_sheet: an overview with front view, details and colours.
- scene character_turnaround_3view: front, side and back.
- scene character_face_turnaround_3view: the face from three angles.
- scene expression_adjustment with prompt listing the expressions needed, for example "smiling, angry, surprised, crying". Run it more than once for more expressions.
Wait for all of them, view_nodes, and rerun any sheet where clothing or colours drift from the master.

# 3. Library
- subjects action save on the master image, with the character name, kind character and the design brief as description.
- Optionally save the turnaround too, named "<name> turnaround".

# 4. Using it
- Group the master and the sheets into a group named after the character.
- For any later image or video of this character, link the master (and the face turnaround for close-ups) as inputs and repeat the key traits from the brief in the prompt.

# Finish
List the nodes made, the subject saved, and the exact trait sentence to reuse in future prompts.
