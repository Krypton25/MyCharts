import { useState } from 'react'
import { t } from '../i18n'
import { EMOJI_CATEGORIES, STAMP_GROUPS, glyphClass } from '../lib/stampGlyphs'

let lastMode: 'emoji' | 'icons' = 'icons' // the picker reopens on the side used last
let lastEmojiTab = EMOJI_CATEGORIES[0].id
let lastIconTab = 0

interface StampPickerProps {
  glyph: string // current stamp
  active: boolean // the stamp tool is on
  onPick: (glyph: string) => void
  isFavorite: (glyph: string) => boolean
  onToggleFavorite: (glyph: string) => void // right-click: in / out of the favorites bar
}

// Menu of the stamp tool: tabs on top (kinds of icons / emoji categories), Emojis // Icons switch at the bottom
function StampPicker({
  glyph,
  active,
  onPick,
  isFavorite,
  onToggleFavorite
}: StampPickerProps): React.JSX.Element {
  const [mode, setModeState] = useState(lastMode)
  const [emojiTab, setEmojiTabState] = useState(lastEmojiTab)
  const [iconTab, setIconTabState] = useState(lastIconTab)
  const setMode = (m: 'emoji' | 'icons'): void => {
    lastMode = m
    setModeState(m)
  }
  const setEmojiTab = (id: string): void => {
    lastEmojiTab = id
    setEmojiTabState(id)
  }
  const setIconTab = (i: number): void => {
    lastIconTab = i
    setIconTabState(i)
  }

  const cell = (ch: string): React.JSX.Element => (
    <button
      key={ch}
      className={'draw-glyph' + (active && glyph === ch ? ' active' : '')}
      title={t(isFavorite(ch) ? 'favRemoveRight' : 'favAddRight')}
      onClick={() => onPick(ch)}
      onContextMenu={(e) => {
        e.preventDefault()
        onToggleFavorite(ch)
      }}
    >
      <span className={glyphClass(ch)}>{ch}</span>
      {isFavorite(ch) && <span className="draw-fav-mark">★</span>}
    </button>
  )

  const cat = EMOJI_CATEGORIES.find((c) => c.id === emojiTab) ?? EMOJI_CATEGORIES[0]
  const group = STAMP_GROUPS[iconTab] ?? STAMP_GROUPS[0]

  return (
    <div className="stamp-picker">
      <div className="stamp-tabs">
        {mode === 'emoji'
          ? EMOJI_CATEGORIES.map((c) => (
              <button
                key={c.id}
                className={'stamp-tab' + (c.id === cat.id ? ' on' : '')}
                title={c.title}
                onClick={() => setEmojiTab(c.id)}
              >
                <span className={glyphClass(c.icon)}>{c.icon}</span>
              </button>
            ))
          : STAMP_GROUPS.map((g, i) => (
              <button
                key={g.label}
                className={'stamp-tab' + (i === iconTab ? ' on' : '')}
                title={t(g.label)}
                onClick={() => setIconTab(i)}
              >
                {g.glyphs[0]}
              </button>
            ))}
      </div>
      <div className="stamp-body">
        {mode === 'emoji' ? (
          cat.sections.map((s) => (
            <div key={s.title}>
              <div className="draw-flyout-title">{s.title}</div>
              <div className="draw-glyphs">{s.items.map(cell)}</div>
            </div>
          ))
        ) : (
          <div>
            <div className="draw-flyout-title">{t(group.label)}</div>
            <div className="draw-glyphs">{group.glyphs.map(cell)}</div>
          </div>
        )}
      </div>
      <div className="stamp-switch">
        <button className={mode === 'emoji' ? 'on' : ''} onClick={() => setMode('emoji')}>
          {t('stampEmojis')}
        </button>
        <button className={mode === 'icons' ? 'on' : ''} onClick={() => setMode('icons')}>
          {t('stampIcons')}
        </button>
      </div>
    </div>
  )
}

export default StampPicker
