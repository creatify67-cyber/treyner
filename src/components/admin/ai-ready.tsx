'use client'

import { createContext, useContext, type ReactNode } from 'react'

const AiReady = createContext(false)

/** Tells the forms whether drafts from the AI can be asked for: only when the site has a key. */
export function AiReadyProvider({ ready, children }: { ready: boolean; children: ReactNode }) {
  return <AiReady value={ready}>{children}</AiReady>
}
export const useAiReady = () => useContext(AiReady)
