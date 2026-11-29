import { lazy, type ComponentType } from 'react'

import type { ToolProps } from './tools'

export const part = (load: () => Promise<ComponentType<ToolProps>>) => lazy(async () => ({ default: await load() }))
