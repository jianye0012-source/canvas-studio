import { create } from 'zustand'

/** LoRA files of a local ComfyUI. Cloud channels take no LoRAs, so the list stays empty; old projects keep their picks. */
export interface Lora { name: string; family: string | null }

export const useLoras = create<{ all: Lora[] | null }>(() => ({ all: [] }))

export async function loadLoras() {}
