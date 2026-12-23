export type Bubble = { text: string; until: number } | null

declare module 'claude-code' {
  interface PluginState {
    sweelia: { isOut: boolean; greeting: number; isGreeting: boolean; bubble: Bubble }
  }
}
