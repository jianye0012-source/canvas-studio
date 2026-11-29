export type Attr = 'gender' | 'age' | 'region' | 'era' | 'build' | 'hair'

export type Attrs = Partial<Record<Attr, string>>

export const ATTRS: Record<Attr, Record<string, string>> = {
  gender: { male: 'male', female: 'female', neutral: 'androgynous' },
  age: { child: 'child', teen: 'teenager', young: 'young adult', middle: 'middle-aged', senior: 'elderly' },
  region: { eastAsia: 'East Asian', western: 'European or American', middleEast: 'Middle Eastern', africa: 'African', other: '' },
  era: { ancient: 'ancient period setting', modern: 'early modern period setting', present: 'present-day setting', future: 'futuristic setting' },
  build: { slim: 'slim build', standard: 'average build', athletic: 'athletic build', full: 'full-figured build' },
  hair: { black: 'black hair', brown: 'brown hair', blonde: 'blonde hair', red: 'red hair', white: 'white hair', other: '' },
}

export const ATTR_KEYS = Object.keys(ATTRS) as Attr[]

export const matchesAttrs = (attrs: Attrs | undefined, filter: Attrs) => ATTR_KEYS.every((k) => !filter[k] || attrs?.[k] === filter[k])
