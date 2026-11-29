/** Built-in fixed prompts of the image tools; the user can replace each one in the Custom workflows dialog (see generation/toolPrompts). */

export const MOCKUP_PROMPT = 'Make the printed design look naturally printed on the product: follow its folds, curvature, fabric or material texture and lighting. ' +
  'Keep the design content and position, the product and the background unchanged.'

export const REPLACE_TEXT_PROMPT = 'Change {0}. Keep the font, color, size and position of the text, and keep everything else in the image unchanged.'

export const PANORAMA_PROMPT = 'A seamless 360 degree equirectangular panorama, 2:1, continuous horizon, no borders.'

/**
 * A panorama from a picture is the empty location around it, used as a set: people in the picture stood in it as giants behind the
 * director's mannequins (a rooftop with a man and a woman). Asked for an empty place after the panorama words, the couple stayed in 3 of
 * 3 seeds on Spark2; told first to remove everyone, 3 of 3 came out empty with the same skyline and light.
 */
export const PANORAMA_IMAGE_PROMPT = 'Remove every person from the reference image, so only the empty place is left: no people, no animals and no vehicles ' +
  'in the foreground. Show that empty place as a seamless 360 degree equirectangular panorama, 2:1, continuous horizon, no borders, ' +
  'keeping its architecture, style and lighting.'

export const RELIGHT_PROMPT = 'Relight this image{light}, with realistic shadows and highlights.{look} Keep the composition, people, faces, outfits and content unchanged.'

export const RELIGHT_REF_PROMPT = 'Image 2 is an abstract swatch of the target lighting colors, not a scene. ' +
  'Relight image 1 so its light color, color temperature, brightness and mood match image 2{light}, with realistic shadows and highlights.{look} ' +
  'Keep the background, setting, composition, people, faces and outfits of image 1 exactly the same.'

export const INPAINT_PROMPT = 'Change only the marked region: {0}. Keep everything else exactly the same.'

export const ERASE_PROMPT = 'This photo has a smeared, blurry patch where something was erased. ' +
  'Repair only that patch so it blends seamlessly into its surroundings as a natural continuation of the background and nearby surfaces, ' +
  'with matching perspective, lighting and texture. Do not add any person, face, head, body part, object, animal or text there. ' +
  'Keep everything else exactly the same.'

export const ERASE_TRACES_PROMPT = 'Something was erased from this picture, leaving a smeared, blurry patch. ' +
  'Repair that patch so it is a natural continuation of the background and nearby surfaces, with matching perspective, lighting and texture. ' +
  'Also remove the shadow, reflection or glow the erased thing left on the surfaces around the patch, so that no trace of it remains. ' +
  'Do not add any person, face, head, body part, object, animal or text. Keep everything else exactly the same.'

export const ERASE_TARGET_PROMPT = 'The {0} was erased from this photo, leaving a smeared, blurry patch. ' +
  'Fill that patch with only what was behind it: the background and nearby surfaces, with matching perspective, lighting and texture. ' +
  'The {0} stays removed, so do not draw it again, and do not add any person, face, head, body part, object, animal or text there. ' +
  'Keep everything else exactly the same.'

export const CUTOUT_BACKDROP_PROMPT = 'This picture is a cut-out subject on an empty background. Keep the subject exactly as it is: the same shape, size, position, ' +
  'colours, materials and details. Place it in front of a plausible neutral studio backdrop, a soft seamless sweep in light grey or warm white, ' +
  'with soft even studio lighting and a natural soft contact shadow on the ground beneath it, so the result reads as one product photograph. {p}'
