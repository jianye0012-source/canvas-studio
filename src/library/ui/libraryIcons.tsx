import { stroke } from '../../ui/icons'

export const IconBatch = () => stroke(16, <><rect x="3" y="3.5" width="4.5" height="4.5" rx="1" /><path d="M4.2 14.5l1 1 2-2.2M10.5 5.75H17M10.5 14.25H17" /></>)

export const IconManage = () => stroke(16, (
  <>
    <rect x="3" y="3" width="5.5" height="5.5" rx="1.2" /><rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2" />
    <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2" /><path d="M14.25 11.5v5.5M11.5 14.25H17" />
  </>
))

export const IconNav = {
  history: () => stroke(16, <><circle cx="10" cy="10" r="7" /><path d="M10 6v4l2.5 2" /></>),
  saved: () => stroke(16, <path d="M5.5 3h9v14L10 13.5 5.5 17z" />),
  uploads: () => stroke(16, <path d="M10 13V3.5M6 7.5l4-4 4 4M4 13.5v1.5a1.5 1.5 0 001.5 1.5h9a1.5 1.5 0 001.5-1.5v-1.5" />),
}
