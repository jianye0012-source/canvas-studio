import type { Args } from '../command'

export default async (args: Args) => (await import('../../director3d/plugin')).directorCode(args)
