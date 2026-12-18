import { create } from 'zustand'

export const useRange = create<{ range: [number, number] | null }>(() => ({ range: null }))

/** The rate being tried in the speed bar, by node id: the node's player plays at it. */
export const useTryRate = create<Record<string, number>>(() => ({}))

export const stamp = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export const TRIM_MIN = 0.5

const shortest = (length: number) => Math.min(length, TRIM_MIN)

export const initialTrim = (length: number): [number, number] => [0, Math.min(length, Math.max(TRIM_MIN, length / 3))]

export function fitTrim([a, b]: [number, number], length: number): [number, number] {
  const min = shortest(length)
  if (b - a >= min) return [a, b]
  return a + min <= length ? [a, a + min] : [Math.max(0, length - min), length]
}
