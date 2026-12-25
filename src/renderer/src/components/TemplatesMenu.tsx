import { useEffect, useState } from 'react'
import { askOverwrite, findByName } from '../lib/askOverwrite'
import ConfirmButton, { DeleteButton } from './ConfirmButton'
import { t, type TextKey } from '../i18n'
import { usePopover } from '../lib/usePopover'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import type { SaveResult, TemplatesApi } from '../lib/useTemplates'
import type { LayoutTemplate } from '../lib/layoutState'
import { TemplatesIcon } from './Icons'
import StyleTemplates from './StyleTemplates'
import type { StyleLook } from '../lib/styleTemplates'
import { isAutoUid } from '../../../shared/indicators'

const DONE_MS = 4000 // a confirmation stays this long

const RESULT_TEXT: Record<Exclude<SaveResult, 'ok'>, TextKey> = {
  duplicate: 'tplDuplicate',
  empty: 'lmEmpty',
  full: 'tplFull',
  unread: 'prefNotRead'
}

// Name field + Save button of a template list. A name already used asks whether to replace that template.
function SaveRow({
  disabled,
  onSave,
  onReplace
}: {
  disabled?: boolean
  onSave: (name: string) => SaveResult | Promise<SaveResult>
  onReplace: (name: string) => boolean | Promise<boolean> // the template of that name takes what is saved now
}): React.JSX.Element {
  const [name, setName] = useState('')
  const [error, setError] = useState<TextKey | null>(null)
  const submit = async (): Promise<void> => {
    const r = await onSave(name)
    const ok =
      r === 'ok' || (r === 'duplicate' && (await askOverwrite(name)) && (await onReplace(name)))
    if (ok) {
      setName('')
      setError(null)
    } else if (r !== 'duplicate') setError(RESULT_TEXT[r])
  }
  return (
    <div className="lm-save">
      <div className="lm-save-row">
        <input
          value={name}
          maxLength={40}
          placeholder={t('tplName')}
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void submit()
          }}
        />
        <button
          className="lm-btn"
          disabled={disabled || !name.trim()}
          onClick={() => void submit()}
        >
          {t('lmSave')}
        </button>
      </div>
      {error && <div className="lm-error">{t(error)}</div>}
    </div>
  )
}

interface TemplatesMenuProps {
  indicators: IndicatorsApi | null // those of the active chart
  templates: TemplatesApi
  onApplyLayout: (tpl: LayoutTemplate) => void
  onCaptureLayout: (name: string) => Promise<SaveResult>
  onOverwriteLayout: (id: string) => Promise<boolean> // the template takes the grid as it is now
  look: StyleLook // everything Settings > Appearance holds now
  onApplyLook: (look: StyleLook) => void
  ticker: string // symbol of the active chart (previews with the ticker in the background)
}

// Top bar: everything saved under a name to be put back later - look of the charts, indicators of a chart,
// layout of the grid
function TemplatesMenu({
  indicators,
  templates,
  onApplyLayout,
  onCaptureLayout,
  onOverwriteLayout,
  look,
  onApplyLook,
  ticker
}: TemplatesMenuProps): React.JSX.Element {
  const { open, setOpen, ref, popRef } = usePopover()
  // a template keeps the chart's own indicators, not the auto drawings of the top bar
  const own = (indicators?.active ?? []).filter((a) => !isAutoUid(a.uid))
  const nameOf = (scriptId: string): string => indicators?.byId.get(scriptId)?.name ?? scriptId
  // Confirmation of the last overwrite, shown under the list it belongs to
  const [done, setDone] = useState<{
    list: 'styles' | 'indicators' | 'layouts'
    text: string
  } | null>(null)
  useEffect(() => {
    if (done === null) return
    const timer = window.setTimeout(() => setDone(null), DONE_MS)
    return () => window.clearTimeout(timer)
  }, [done])

  return (
    <div className="ct-menu templates-menu" ref={ref}>
      <button
        className="ct-btn"
        title={t('templatesTip')}
        aria-label={t('templatesWord')}
        onClick={() => setOpen(!open)}
      >
        <TemplatesIcon />
        <span className="ct-label">{t('templatesWord')}</span>
        <span className="ct-caret">▾</span>
      </button>
      {open && (
        <div ref={popRef} className="ct-pop lm-pop tpl-pop">
          <div className="lm-body">
            <div className="ct-group">{t('stlTitle')}</div>
            {templates.styles.list.length === 0 && <div className="lm-empty">{t('stlEmpty')}</div>}
            <StyleTemplates
              templates={templates.styles.list}
              current={look}
              ticker={ticker}
              onApply={onApplyLook}
              onOverwrite={(tpl) => {
                if (templates.styles.overwrite(tpl.id, { look }))
                  setDone({
                    list: 'styles',
                    text: t('stlOverwritten').replace('{name}', tpl.name)
                  })
              }}
              onDelete={templates.styles.remove}
            />
            {done?.list === 'styles' && <div className="srv-done">✓ {done.text}</div>}
            <SaveRow
              onSave={(name) => templates.styles.save(name, { look })}
              onReplace={(name) => {
                const tpl = findByName(templates.styles.list, name)
                return tpl ? templates.styles.overwrite(tpl.id, { look }) : false
              }}
            />

            <div className="ct-group">{t('lmIndTemplates')}</div>
            {templates.indicators.list.length === 0 && (
              <div className="lm-empty">{t('lmNoTemplates')}</div>
            )}
            {templates.indicators.list.map((tp) => (
              <div key={tp.id} className="lm-row">
                <span
                  className="lm-name"
                  title={tp.items.map((i) => nameOf(i.scriptId)).join(', ')}
                >
                  {tp.name} <i>({tp.items.length})</i>
                </span>
                <ConfirmButton
                  label={t('tplOverwrite')}
                  disabled={own.length === 0}
                  title={t('tplOverwriteTip')}
                  onConfirm={() => {
                    if (templates.indicators.overwrite(tp.id, { items: own }))
                      setDone({
                        list: 'indicators',
                        text: t('tplOverwritten').replace('{name}', tp.name)
                      })
                  }}
                />
                <button
                  className="lm-btn"
                  onClick={() => indicators?.applyTemplate(tp.items, 'replace')}
                >
                  {t('lmApply')}
                </button>
                <button
                  className="lm-btn"
                  title={t('tplAddTip')}
                  onClick={() => indicators?.applyTemplate(tp.items, 'add')}
                >
                  +
                </button>
                <DeleteButton onConfirm={() => templates.indicators.remove(tp.id)} />
              </div>
            ))}
            {done?.list === 'indicators' && <div className="srv-done">✓ {done.text}</div>}
            <SaveRow
              disabled={own.length === 0}
              onSave={(name) => templates.indicators.save(name, { items: own })}
              onReplace={(name) => {
                const tp = findByName(templates.indicators.list, name)
                return tp ? templates.indicators.overwrite(tp.id, { items: own }) : false
              }}
            />

            <div className="ct-group">{t('lmLayoutTemplates')}</div>
            {templates.layouts.list.length === 0 && (
              <div className="lm-empty">{t('lmNoTemplates')}</div>
            )}
            {templates.layouts.list.map((tp) => (
              <div key={tp.id} className="lm-row">
                <span className="lm-name">
                  {tp.name}{' '}
                  <i>
                    ({tp.cols} × {tp.rows})
                  </i>
                </span>
                <ConfirmButton
                  label={t('tplOverwrite')}
                  title={t('tplLayoutOverwriteTip')}
                  onConfirm={() =>
                    void onOverwriteLayout(tp.id).then(
                      (ok) =>
                        ok &&
                        setDone({
                          list: 'layouts',
                          text: t('tplLayoutOverwritten').replace('{name}', tp.name)
                        })
                    )
                  }
                />
                <button
                  className="lm-btn"
                  onClick={() => {
                    onApplyLayout(tp)
                    setOpen(false)
                  }}
                >
                  {t('lmApply')}
                </button>
                <DeleteButton onConfirm={() => templates.layouts.remove(tp.id)} />
              </div>
            ))}
            {done?.list === 'layouts' && <div className="srv-done">✓ {done.text}</div>}
            <SaveRow
              onSave={onCaptureLayout}
              onReplace={(name) => {
                const tp = findByName(templates.layouts.list, name)
                return tp ? onOverwriteLayout(tp.id) : false
              }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

export default TemplatesMenu
