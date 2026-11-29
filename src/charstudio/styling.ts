export type StyleKind = 'hair' | 'makeup' | 'outfit'
export type Gender = 'female' | 'male'

export interface StyleItem { kind: StyleKind; category: string; gender: Gender | 'any'; key: string; prompt: string }

type Row = [string, string]

const group = (kind: StyleKind, category: string, rows: [string, Gender | 'any', string][]): StyleItem[] => rows.map(([key, gender, prompt]) => ({ kind, category, gender, key, prompt }))

export const CATALOG: StyleItem[] = [
  ...group('hair', 'short', [
    ['pixie', 'female', 'a cropped pixie cut with a soft textured fringe'],
    ['earBob', 'female', 'a straight ear-length bob'],
    ['crewCut', 'male', 'a short tapered crew cut'],
    ['buzz', 'any', 'an even, very short buzz cut'],
    ['texturedCrop', 'male', 'a short textured crop with a blunt fringe'],
    ['sidePart', 'male', 'short hair combed into a neat side part'],
    ['quiff', 'male', 'short sides with a tall brushed-up quiff'],
    ['undercut', 'any', 'an undercut with shaved sides and longer hair on top'],
    ['shortCurls', 'any', 'short tight natural curls'],
    ['shortShag', 'any', 'a short choppy shag cut with lots of layers'],
  ]),
  ...group('hair', 'medium', [
    ['lob', 'female', 'a collarbone-length long bob with a slight bend'],
    ['curtainBangs', 'female', 'shoulder-length hair with curtain bangs parted in the middle'],
    ['flippedEnds', 'female', 'shoulder-length hair with the ends flipped outward'],
    ['wolfCut', 'any', 'a layered wolf cut, shaggy on top and longer at the nape'],
    ['centrePart', 'male', 'medium-length hair parted in the centre and tucked behind the ears'],
    ['slickedBack', 'male', 'hair combed straight back with a light shine'],
    ['surferWaves', 'male', 'loose sun-bleached waves down to the jaw'],
    ['mullet', 'any', 'short at the front and sides and longer at the back'],
    ['afro', 'any', 'a full, rounded natural afro'],
  ]),
  ...group('hair', 'long', [
    ['sleekStraight', 'female', 'long glossy straight hair worn down'],
    ['softWaves', 'female', 'long hair in loose soft waves'],
    ['longCurls', 'female', 'long voluminous spiral curls'],
    ['highPony', 'female', 'a sleek high ponytail'],
    ['lowPony', 'any', 'a low ponytail tied at the nape'],
    ['sideBraid', 'any', 'one long braid falling over the shoulder'],
    ['twoBraids', 'female', 'two long braids, one on each side'],
    ['halfUp', 'female', 'long hair with the top half tied back'],
    ['boxBraids', 'any', 'long box braids'],
    ['longLoose', 'male', 'shoulder-length loose hair tucked behind the ears'],
  ]),
  ...group('hair', 'updo', [
    ['topKnot', 'any', 'hair gathered into a round top knot'],
    ['messyBun', 'female', 'a loose messy bun with strands falling around the face'],
    ['lowChignon', 'female', 'a smooth low chignon at the nape'],
    ['frenchTwist', 'female', 'an elegant vertical French twist'],
    ['braidedCrown', 'female', 'braids wrapped around the head like a crown'],
    ['twoBuns', 'female', 'two small buns high on each side of the head'],
    ['manBun', 'male', 'long hair tied into a bun at the back of the head'],
    ['bridalUpdo', 'female', 'a soft romantic updo with a few loose curls and small pearl pins'],
  ]),
  ...group('hair', 'heritage', [
    ['hanLowKnot', 'female', 'Han dynasty style hair parted in the centre and tied in a low knot down the back'],
    ['tangHighBun', 'female', 'a tall Tang dynasty bun decorated with gold hairpins and fresh flowers'],
    ['songFloralCrown', 'female', 'a Song dynasty bun under a light floral crown'],
    ['mingJadeBun', 'female', 'a neat Ming dynasty bun held by a jade hairpin'],
    ['qingHeaddress', 'female', 'a flat Qing court headdress with silk flowers and tassels'],
    ['scholarCrown', 'male', 'a topknot held by a small hair crown and pin, the rest worn loose'],
    ['wandererHalfUp', 'male', 'long hair half tied up with a cloth band, loose ends moving in the wind'],
    ['officerKnot', 'male', 'a tight high topknot under a metal crown'],
    ['qingQueue', 'male', 'a shaved forehead with one long queue braid down the back'],
  ]),
  ...group('hair', 'vintage', [
    ['fingerWaves', 'female', 'glossy 1920s finger waves close to the head'],
    ['victoryRolls', 'female', '1940s victory rolls pinned above the forehead'],
    ['greasedPomp', 'male', 'a high greased 1950s pompadour'],
    ['beehive', 'female', 'a tall teased 1960s beehive'],
    ['featheredLayers', 'any', 'feathered 1970s layers swept back from the face'],
    ['bigPerm', 'any', 'a big voluminous 1980s perm'],
  ]),
  ...group('hair', 'genre', [
    ['elvenFlow', 'any', 'very long silky hair with small braids and leaf ornaments'],
    ['warriorBraids', 'any', 'shaved sides with thick braids running back over the head'],
    ['wildMane', 'male', 'a wild untamed mane with wind-blown strands'],
    ['weightless', 'female', 'extremely long hair floating as if underwater'],
    ['neonStreaks', 'any', 'an undercut with glowing neon-dyed streaks'],
    ['silverAsymmetric', 'female', 'an asymmetric silver bob, longer on one side'],
    ['fibreBraids', 'any', 'braids woven with thin glowing fibre-optic strands'],
  ]),
  ...group('hair', 'kids', [
    ['bowlCut', 'any', 'a round bowl cut with a straight fringe'],
    ['pigtails', 'female', 'two short pigtails tied with ribbons'],
    ['spiky', 'male', 'short spiky hair'],
    ['littleCurls', 'any', 'soft short curls'],
  ]),
  ...group('makeup', 'natural', [
    ['bareSkin', 'any', 'a clean bare face with natural skin texture'],
    ['dewy', 'female', 'fresh dewy skin with a light tint on the lips and cheeks'],
    ['softMatte', 'female', 'soft matte skin with muted rose tones'],
    ['groomed', 'male', 'lightly groomed skin and tidy brows with no visible makeup'],
    ['sunKissed', 'any', 'warm sun-kissed cheeks and nose'],
    ['freckles', 'any', 'a scatter of natural freckles across the nose and cheeks'],
  ]),
  ...group('makeup', 'evening', [
    ['redCarpet', 'female', 'polished evening makeup with a soft highlight and defined lips'],
    ['smokyEyes', 'any', 'dark blended smoky eyes'],
    ['graphicLiner', 'female', 'bold graphic eyeliner shapes'],
    ['boldLip', 'female', 'a bold red lip on clean skin'],
    ['glitter', 'female', 'shimmering glitter on the lids and cheekbones'],
    ['editorial', 'any', 'avant-garde editorial makeup with sculpted cheeks'],
  ]),
  ...group('makeup', 'decades', [
    ['twenties', 'female', 'thin arched brows, dark rounded lids and a small dark lip'],
    ['forties', 'female', 'matte skin, strong brows and a bright red lip'],
    ['sixties', 'female', 'heavy upper lashes, cut-crease eyes and a pale lip'],
    ['seventies', 'any', 'shimmery eyeshadow and bronzed cheeks'],
    ['eighties', 'female', 'bright blush, blue eyeshadow and frosted lips'],
    ['nineties', 'female', 'thin brows, brown-lined lips and matte skin'],
  ]),
  ...group('makeup', 'heritage', [
    ['hanRouge', 'female', 'Han dynasty makeup with pale skin, rosy cheeks and a small red lip'],
    ['tangFloralMark', 'female', 'Tang dynasty makeup with a red flower mark between the brows and bold blush'],
    ['songPearls', 'female', 'Song dynasty makeup with small pearls placed along the cheekbones'],
    ['mingWillow', 'female', 'restrained Ming dynasty makeup with soft willow-leaf brows'],
    ['operaHeroine', 'female', 'Chinese opera heroine makeup with a white base and pink-red eyes'],
    ['operaScholar', 'male', 'Chinese opera scholar makeup with lifted brows and rosy eyes'],
    ['paintedFace', 'male', 'a bold Chinese opera painted face in red, black and white'],
  ]),
  ...group('makeup', 'character', [
    ['aged', 'any', 'aging makeup with deep wrinkles, sagging skin and age spots'],
    ['unwell', 'any', 'sickly pale skin, dark circles and cracked lips'],
    ['afterFight', 'any', 'bruises, a split lip and a cut on the brow'],
    ['sleepless', 'any', 'tired eyes with dark circles and slightly puffy lids'],
    ['weathered', 'any', 'weathered skin, windburnt cheeks and squint lines'],
    ['grimy', 'any', 'smudges of dirt, soot and sweat across the face'],
    ['oldScar', 'any', 'a healed scar running across one cheek'],
  ]),
  ...group('makeup', 'creature', [
    ['vampire', 'any', 'deathly pale skin, red-rimmed eyes and dark lips'],
    ['undead', 'any', 'rotting grey-green skin with sunken eyes'],
    ['ghost', 'any', 'translucent bluish skin and hollow dark eyes'],
    ['elfin', 'any', 'luminous skin, silver highlights and pointed ear tips'],
    ['androidSeams', 'any', 'fine panel seams along the jaw and temples with faint glowing lines'],
    ['warPaint', 'any', 'bold painted stripes across the eyes and cheeks'],
    ['scales', 'any', 'iridescent scales spreading from the temples down the neck'],
  ]),
  ...group('outfit', 'everyday', [
    ['jeansTee', 'any', 'a plain T-shirt with straight-leg jeans and sneakers'],
    ['cardiganSkirt', 'female', 'a soft knit cardigan over a top with a midi skirt'],
    ['sundress', 'female', 'a light floral sundress'],
    ['hoodieCargo', 'any', 'an oversized hoodie with cargo pants'],
    ['denimJacket', 'any', 'a washed denim jacket over a white tee'],
    ['trenchCoat', 'any', 'a belted beige trench coat'],
    ['puffer', 'any', 'a quilted puffer jacket with a knit hat'],
    ['linenSet', 'any', 'a loose linen shirt and trousers'],
    ['pajamas', 'any', 'soft striped cotton pajamas'],
    ['leatherJacket', 'any', 'a black leather biker jacket and boots'],
  ]),
  ...group('outfit', 'work', [
    ['officeSuit', 'female', 'a tailored blazer and trousers'],
    ['businessSuit', 'male', 'a dark two-piece suit with a tie'],
    ['doctor', 'any', 'a white lab coat over scrubs with a stethoscope'],
    ['nurse', 'any', 'light blue nurse scrubs'],
    ['chef', 'any', 'a white double-breasted chef jacket and apron'],
    ['police', 'any', 'a dark blue police uniform with a cap'],
    ['firefighter', 'any', 'a firefighter turnout coat and helmet'],
    ['pilot', 'any', 'an airline pilot uniform with epaulettes'],
    ['mechanic', 'any', 'oil-stained work overalls'],
    ['barista', 'any', 'a shirt with rolled sleeves and a canvas apron'],
    ['schoolBlazer', 'any', 'a school blazer with a tie and a pleated skirt or trousers'],
    ['schoolTracksuit', 'any', 'a zip-up school tracksuit uniform'],
  ]),
  ...group('outfit', 'active', [
    ['running', 'any', 'a running vest, shorts and trainers'],
    ['yoga', 'female', 'a fitted yoga top and leggings'],
    ['basketball', 'male', 'a basketball jersey and shorts'],
    ['hiking', 'any', 'a waterproof shell jacket, hiking boots and a backpack'],
    ['ski', 'any', 'a bright ski suit with goggles'],
    ['cycling', 'any', 'a tight cycling jersey and a helmet'],
    ['boxing', 'any', 'boxing shorts and hand wraps'],
    ['swimwear', 'any', 'swimwear with a towel over the shoulder'],
  ]),
  ...group('outfit', 'occasion', [
    ['ballGown', 'female', 'a floor-length satin ball gown'],
    ['cocktailDress', 'female', 'a fitted knee-length cocktail dress'],
    ['tuxedo', 'male', 'a black tuxedo with a bow tie'],
    ['weddingDress', 'female', 'a white lace wedding dress with a veil'],
    ['groomSuit', 'male', 'a light grey wedding suit with a boutonniere'],
    ['chineseWedding', 'any', 'a red embroidered Chinese wedding outfit'],
    ['mourning', 'any', 'plain black mourning clothes'],
    ['graduation', 'any', 'a graduation gown and mortarboard'],
  ]),
  ...group('outfit', 'heritage', [
    ['hanWrapRobe', 'any', 'a Han dynasty wrapped robe with a curved hem'],
    ['tangHighWaist', 'female', 'a Tang dynasty dress tied high above the chest with a long shawl'],
    ['tangRoundCollar', 'male', 'a Tang dynasty round-collar robe with a belt and boots'],
    ['songLongJacket', 'female', 'a Song dynasty long open jacket over a slim skirt'],
    ['mingHorseFace', 'female', 'a Ming dynasty standing-collar jacket over a pleated horse-face skirt'],
    ['mingScholarRobe', 'male', 'a Ming dynasty scholar robe with wide sleeves'],
    ['courtOfficial', 'male', 'a court official robe with an embroidered square badge and a winged hat'],
    ['empress', 'female', 'an ornate imperial gown with phoenix embroidery'],
    ['generalArmour', 'any', 'lamellar armour with shoulder guards and a cape'],
    ['swordsman', 'any', 'a dark fitted martial robe with arm guards and a sword'],
    ['qingCourt', 'any', 'a Qing dynasty court robe with horse-hoof cuffs'],
  ]),
  ...group('outfit', 'decades', [
    ['qipao', 'female', 'a fitted silk qipao with a high collar'],
    ['longGown', 'male', 'a plain traditional Chinese long gown'],
    ['schoolgirl1910s', 'female', 'a light blue short jacket and black skirt of an early-1900s schoolgirl'],
    ['flapper', 'female', 'a beaded 1920s flapper dress'],
    ['pinstripe30s', 'male', 'a 1930s pinstripe three-piece suit and a fedora'],
    ['swingDress', 'female', 'a polka-dot swing dress with a petticoat'],
    ['greaser', 'male', 'a white tee, rolled jeans and a leather jacket'],
    ['workerBlues', 'any', 'a blue cotton worker jacket and cap'],
    ['flares', 'any', 'flared trousers and a patterned shirt with a wide collar'],
    ['shellSuit', 'any', 'a shiny colour-blocked tracksuit'],
  ]),
  ...group('outfit', 'genre', [
    ['wizardRobe', 'any', 'a long star-embroidered wizard robe with a hood'],
    ['ranger', 'any', 'a leather and green cloth ranger outfit with a cloak'],
    ['knight', 'any', 'polished full plate armour with a tabard'],
    ['immortalRobes', 'any', 'flowing layered white robes with a silk sash'],
    ['starshipCrew', 'any', 'a fitted starship crew jumpsuit with insignia'],
    ['spacesuit', 'any', 'a bulky white spacesuit with a helmet'],
    ['cyberStreet', 'any', 'a cropped jacket with neon trim, techwear straps and visor glasses'],
    ['powerArmour', 'any', 'heavy mechanical power armour'],
    ['wasteland', 'any', 'patched layers, goggles, a scarf and scrap-metal pads'],
    ['steampunk', 'any', 'a leather waistcoat with brass gears and goggles'],
  ]),
]

export const CATEGORIES: Record<StyleKind, string[]> = {
  hair: ['short', 'medium', 'long', 'updo', 'heritage', 'vintage', 'genre', 'kids'],
  makeup: ['natural', 'evening', 'decades', 'heritage', 'character', 'creature'],
  outfit: ['everyday', 'work', 'active', 'occasion', 'heritage', 'decades', 'genre'],
}

export const HAIR_COLORS: Row[] = [
  ['#0b0b0b', 'jet black'], ['#23170b', 'dark brown'], ['#5c3518', 'chestnut brown'], ['#80512d', 'caramel brown'], ['#ac7650', 'light brown'],
  ['#d2a27d', 'honey blonde'], ['#6c5a4e', 'ash brown'], ['#818181', 'silver grey'], ['#d8d0c4', 'platinum'], ['#f0e2c8', 'pale blonde'],
]

export const LIP_COLORS: Row[] = [
  ['#662630', 'deep wine'], ['#8f3341', 'brick red'], ['#b24454', 'raspberry'], ['#c85f6a', 'coral rose'], ['#8e3b52', 'berry'],
  ['#9d5266', 'mauve'], ['#b56f71', 'dusty rose'], ['#d28b8a', 'peach pink'], ['#6f3541', 'plum'], ['#d3a29f', 'nude pink'],
]

export interface Styling { hair?: string; hairColor?: string; makeup?: string; lipColor?: string; outfit?: string }

const colorWord = (rows: Row[], hex: string) => rows.find(([h]) => h === hex)?.[1] ?? `the color ${hex}`

export const itemId = (i: StyleItem) => `${i.kind}.${i.key}`

const byId = (id: string | undefined) => CATALOG.find((i) => itemId(i) === id)

const FULL_BODY = 'Keep the complete full-body framing of the input image from the top of the head to the feet; do not crop it into a portrait.'

export function stylingSteps(s: Styling): string[] {
  const parts: string[] = []
  const hair = byId(s.hair)
  if (hair) parts.push(`Change the hairstyle to ${hair.prompt}.`)
  if (s.hairColor) parts.push(`Change only the hair color to ${colorWord(HAIR_COLORS, s.hairColor)} (${s.hairColor}), keeping the hair length and texture.`)
  const makeup = byId(s.makeup)
  if (makeup) parts.push(`Apply ${makeup.prompt}.`)
  if (s.lipColor) parts.push(`Change only the lipstick color to ${colorWord(LIP_COLORS, s.lipColor)} (${s.lipColor}).`)
  const outfit = byId(s.outfit)
  if (outfit) parts.push(`Dress the person in ${outfit.prompt}, full outfit visible.`)
  return parts.map((p) => `${p} ${FULL_BODY}`)
}
