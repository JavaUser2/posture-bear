export type Reminder = { quip: string; tip: string }

declare module 'claude-code' {
  interface PluginState {
    'posture-bear': { shown: Shaped<Reminder | null>; frame: number }
  }
}
