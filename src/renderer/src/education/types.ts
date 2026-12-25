import type { FigureId } from './figures'
import type { TermId } from './glossary'
import type { CalcId } from './Calculators'

// Content of the Trading Education panel: plain data (content/*.ts), drawn by panels/EducationPanel.tsx

export type EduLevel = 'beginner' | 'intermediate' | 'advanced' // what the reader picked (saved)
export type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced' // of a concept

export type EduTabId =
  | 'market'
  | 'priceAction'
  | 'indicators'
  | 'strategy'
  | 'options'
  | 'risk'
  | 'execution'
  | 'psychology'
  | 'macro'

// One concept = one card. Only the title, the difficulty and the definition are always there.
export interface Concept {
  id: string // unique in its tab
  title: string
  difficulty: Difficulty // shown from this level up
  group?: string // heading above the first card of the group; a topic with groups has a table of contents
  definition: string // one or two sentences
  figures?: readonly FigureId[]
  detected?: boolean // candlestick patterns: found by the app itself or not
  traits?: { spot: string; context: string; limits: string } // of a pattern
  points?: readonly string[] // how to read it, for everyone
  steps?: readonly string[] // a routine, numbered
  table?: { head: readonly string[]; rows: readonly (readonly string[])[] }
  formula?: {
    rule: string
    where?: readonly (readonly [symbol: string, meaning: string])[] // every variable the rule uses
    example?: string
  }
  depth?: readonly string[] // more: shown in Advanced, and in Intermediate on the Beginner cards
  takeaway?: string
  mistake?: string
  calc?: CalcId
  terms?: readonly TermId[] // links to the glossary
}

export interface Topic {
  id: string // unique in its tab, saved nowhere
  title: string
  concepts: readonly Concept[]
}

export interface EduTab {
  id: EduTabId
  title: string
  main?: boolean // label in bold
  topics: readonly Topic[]
}
