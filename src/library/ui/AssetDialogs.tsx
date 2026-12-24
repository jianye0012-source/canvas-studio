import { create } from 'zustand'

import type { Draft, SubjectPrefill } from '../assets'
import { SaveAssetDialog } from './SaveAssetDialog'
import { SubjectDialog } from './SubjectDialog'

const useAssetDialogs = create<{ save: Draft[] | null; subject: SubjectPrefill | null }>(() => ({ save: null, subject: null }))

export const openSaveAsset = (drafts: Draft[]) => useAssetDialogs.setState({ save: drafts })

export const openCreateSubject = (prefill: SubjectPrefill) => useAssetDialogs.setState({ subject: prefill })

export function AssetDialogs() {
  const { save, subject } = useAssetDialogs()
  return (
    <>
      {save && <SaveAssetDialog drafts={save} onClose={() => useAssetDialogs.setState({ save: null })} />}
      {subject && <SubjectDialog prefill={subject} onClose={() => useAssetDialogs.setState({ subject: null })} />}
    </>
  )
}
