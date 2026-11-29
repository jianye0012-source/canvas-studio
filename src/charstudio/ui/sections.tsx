import type { ComponentType } from 'react'

import type { Subject } from '../../library/library'
import { BodyPanel } from './BodyPanel'
import { FeaturesPanel } from './FeaturesPanel'
import { IconBody, IconFace, IconFeatures, IconStyling, IconVoice } from './icons'
import { RetouchPanel } from './RetouchPanel'
import { StylingPanel } from './StylingPanel'
import { VoicePanel } from './VoicePanel'

export type Section = 'retouch' | 'features' | 'body' | 'styling' | 'voice'

export const SECTIONS: { id: Section; Icon: ComponentType; Panel: ComponentType<{ subject: Subject }>; half?: boolean }[] = [
  { id: 'retouch', Icon: IconFace, Panel: RetouchPanel, half: true },
  { id: 'features', Icon: IconFeatures, Panel: FeaturesPanel, half: true },
  { id: 'body', Icon: IconBody, Panel: BodyPanel },
  { id: 'styling', Icon: IconStyling, Panel: StylingPanel },
  { id: 'voice', Icon: IconVoice, Panel: VoicePanel },
]
