import { create } from 'zustand'

import { t } from '../i18n'

/** ComfyReel could spread jobs over LAN ComfyUI machines. Generation now goes to cloud channels, so there is only this machine. */
export interface Instance { id: string; label: string; host: string; port: number; enabled: boolean }
export interface InstanceStatus { id: string; online: boolean; queue?: number; models?: string[]; error?: string }

interface InstancesState { instances: Instance[]; statuses: Record<string, InstanceStatus>; target: string }

export const useInstances = create<InstancesState>(() => ({ instances: [], statuses: {}, target: 'local' }))

export async function refreshInstanceStatus() {}
export async function loadInstances() {}

export const hostNames = (ids: string[]) => ids.map(() => t('runOn.local'))

export function instanceState(_status: InstanceStatus | undefined): string {
  return t('runOn.local')
}
