import { t } from '../i18n'
import type { Drawing, LineStyle } from '../../../shared/drawings'
import { DEFAULT_SETTINGS, KINDS } from './drawingKinds'
import { ICON_PATHS, type IconName } from './iconPaths'

// Floating edit bar above the selected drawing: color, width, line style, lock, clone, alert, settings, delete.
// Plain DOM (it follows the drawing at every paint, without a React render).

export interface EditBarActions {
  update: (id: string, patch: Partial<Drawing>) => void
  clone: (id: string) => void
  alert: (id: string) => void
  settings: (id: string) => void
  remove: (id: string) => void
}

const WIDTHS = [1, 2, 3, 4, 5]
const STYLES: LineStyle[] = ['solid', 'dashed', 'dotted']
const STYLE_GLYPH: Record<LineStyle, string> = { solid: '───', dashed: '- - -', dotted: '·····' }

const iconOf = (name: IconName): string =>
  '<svg class="ui-icon" width="1.15em" height="1.15em" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
  'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  ICON_PATHS[name].map((d) => `<path d="${d}" />`).join('') +
  '</svg>'

const button = (icon: IconName, title: string, onClick: () => void): HTMLButtonElement => {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'draw-bar-btn'
  b.innerHTML = iconOf(icon) // constants of the app, never user text
  b.title = title
  b.addEventListener('click', onClick)
  return b
}

const select = <T extends string | number>(
  values: T[],
  current: T,
  label: (v: T) => string,
  title: string,
  onPick: (v: T) => void
): HTMLSelectElement => {
  const s = document.createElement('select')
  s.className = 'draw-bar-select'
  s.title = title
  for (const v of values) {
    const o = document.createElement('option')
    o.value = String(v)
    o.textContent = label(v)
    o.selected = v === current
    s.appendChild(o)
  }
  s.addEventListener('change', () => {
    const v = values.find((x) => String(x) === s.value)
    if (v !== undefined) onPick(v)
  })
  return s
}

export function createEditBar(actions: EditBarActions): {
  el: HTMLDivElement
  show: (d: Drawing, alertOn: boolean | null) => void // null: no alert on this kind of drawing
  hide: () => void
} {
  const el = document.createElement('div')
  el.className = 'draw-bar'
  el.style.display = 'none'
  let key = ''

  const build = (d: Drawing, alertOn: boolean | null): void => {
    el.replaceChildren()
    const keys = KINDS[d.kind].settings ?? DEFAULT_SETTINGS
    const locked = d.locked === true
    if (keys.includes('color')) {
      const c = document.createElement('input')
      c.type = 'color'
      c.className = 'draw-bar-color'
      c.value = d.color.slice(0, 7)
      c.title = t('barColor')
      c.disabled = locked
      // the opacity of the drawing stays
      c.addEventListener('change', () =>
        actions.update(d.id, { color: c.value + d.color.slice(7) })
      )
      el.appendChild(c)
    }
    if (keys.includes('width') && !locked)
      el.appendChild(
        select(
          WIDTHS,
          WIDTHS.includes(d.lineWidth) ? d.lineWidth : 1,
          (w) => `${w}px`,
          t('barWidth'),
          (w) => actions.update(d.id, { lineWidth: w })
        )
      )
    if (keys.includes('style') && !locked)
      el.appendChild(
        select(
          STYLES,
          d.options?.lineStyle ?? 'solid',
          (s) => STYLE_GLYPH[s],
          t('barStyle'),
          (s) => actions.update(d.id, { options: { ...d.options, lineStyle: s } })
        )
      )
    el.append(
      button(locked ? 'lock' : 'unlock', locked ? t('dcmUnlock') : t('dcmLock'), () =>
        actions.update(d.id, { locked: !locked })
      ),
      button('copy', t('dcmDuplicate'), () => actions.clone(d.id)),
      ...(alertOn === null
        ? []
        : [button(alertOn ? 'bell' : 'bellOff', t('barAlert'), () => actions.alert(d.id))]),
      button('gear', t('toolSettings'), () => actions.settings(d.id))
    )
    if (!locked) el.appendChild(button('trash', t('dcmDelete'), () => actions.remove(d.id)))
  }

  return {
    el,
    show: (d, alertOn) => {
      const next = JSON.stringify([
        d.id,
        d.color,
        d.lineWidth,
        d.options?.lineStyle,
        d.locked,
        alertOn
      ])
      if (next !== key) {
        key = next
        build(d, alertOn)
      }
      el.style.display = 'flex'
    },
    hide: () => {
      el.style.display = 'none'
    }
  }
}
