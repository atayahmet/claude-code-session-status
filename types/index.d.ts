export type Limit = { label: string; percent: number; left: string | null; at: string | null }

export type Info = {
  model: string
  percent: number | null
  tokens: number | null
  window: number
  usd: number | null
  limits: Limit[]
}

export type Place = { isWorktree: boolean; root: string; mainRoot: string | null; branch: string | null }

declare module 'claude-code' {
  interface PluginState {
    'session-status': { info: Info | null; place: Place | null; effort: string | null }
  }
}
