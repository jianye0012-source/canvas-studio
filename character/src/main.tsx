import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeProvider } from '@/components/theme/ThemeProvider'
import { initI18n } from '@/i18n'
import { StudioProvider } from '@/store/studioStore'
import { routeTree } from './routeTree.gen'
import { PROVIDER_META } from '@/services/aiGenerator'
import './index.css'
import './notifications.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Infinity,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

/** The image models of Canvas Studio's channels, offered as the models of the "模型渠道" provider. */
async function loadChannelModels() {
  try {
    const res = await fetch('/api/models?kind=image', { cache: 'no-store' })
    const body = (await res.json()) as { models: { ref: string; label: string; channelName: string; kinds: string[] }[] }
    const edit = body.models.filter((m) => m.kinds.includes('image-edit'))
    PROVIDER_META.canvas.models = [{ value: '', label: '默认图片编辑模型' }, ...(edit.length ? edit : body.models).map((m) => ({ value: m.ref, label: `${m.channelName} · ${m.label}` }))]
  } catch { /* the default model still works */ }
}
void loadChannelModels()

const router = createRouter({
  routeTree,
  basepath: '/character',
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
  interface StaticDataRouteOption {
    title?: string
  }
}

// 默认中文无需等待；选择了英文 / 泰文时先加载对应文案再渲染
void initI18n().finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <StudioProvider>
          <RouterProvider router={router} />
        </StudioProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>
))
