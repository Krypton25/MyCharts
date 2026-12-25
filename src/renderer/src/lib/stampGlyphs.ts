import type { TextKey } from '../i18n'

// Flat icon or color emoji: Windows has the same character in two fonts, 'Segoe UI Symbol' (flat, takes the color
// of the drawing) and 'Segoe UI Emoji' (colored). A glyph is drawn colored when it asks for it (U+FE0F) or is an
// emoji by default, unless it asks for text (U+FE0E). The font list follows, so an emoji of the Emoji menu is
// never drawn as a silhouette (before, 'Segoe UI Symbol' came first for every stamp).
const TEXT_STYLE = '\uFE0E'
const COLOR_STYLE = '\uFE0F'
const EMOJI_DEFAULT = /\p{Emoji_Presentation}/u
export const isColorGlyph = (s: string): boolean =>
  !s.includes(TEXT_STYLE) && (s.includes(COLOR_STYLE) || EMOJI_DEFAULT.test(s))
// the same lists as --font-symbols and --font-emoji (base.css)
const SYMBOL_FONTS = `'Segoe UI Symbol', 'Segoe UI Emoji', 'Apple Symbols', 'Noto Sans Symbols 2', 'Noto Sans Symbols', 'Apple Color Emoji', 'Noto Color Emoji', system-ui, sans-serif`
const EMOJI_FONTS = `'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', 'Segoe UI Symbol', 'Noto Sans Symbols 2', system-ui, sans-serif`
export const glyphFont = (size: number, s: string): string =>
  `${size}px ${isColorGlyph(s) ? EMOJI_FONTS : SYMBOL_FONTS}`
export const glyphClass = (s: string): string => (isColorGlyph(s) ? 'emoji-glyph' : '')
// An icon that would be an emoji by default stays flat
const flat = (s: string): string => (EMOJI_DEFAULT.test(s) ? s + TEXT_STYLE : s)

// ---------- Icons: monochrome characters (they take the color of the drawing) ----------
// One tab per group in the picker. To add one, just put it in a list.
const ICON_GROUPS: { label: TextKey; glyphs: string[] }[] = [
  {
    label: 'glyphMarks',
    glyphs: [
      '✓',
      '✔',
      '✗',
      '✘',
      '★',
      '☆',
      '✚',
      '✖',
      '✳',
      '✴',
      '❖',
      '♦',
      '♠',
      '♣',
      '♥',
      '♡',
      '☑',
      '☒',
      '✪',
      '✯',
      '❂',
      '☯'
    ]
  },
  {
    label: 'glyphShapes',
    glyphs: [
      '●',
      '○',
      '◆',
      '◇',
      '■',
      '□',
      '▲',
      '△',
      '▼',
      '▽',
      '◀',
      '▶',
      '◐',
      '◑',
      '◉',
      '◎',
      '▪',
      '▫',
      '⬟',
      '⬢',
      '⬡',
      '⬠'
    ]
  },
  {
    label: 'glyphArrows',
    glyphs: [
      '⬆',
      '⬇',
      '⬅',
      '➡',
      '↗',
      '↘',
      '↖',
      '↙',
      '⇧',
      '⇩',
      '⇦',
      '⇨',
      '➤',
      '↻',
      '↺',
      '⟲',
      '⇈',
      '⇊',
      '⤴',
      '⤵',
      '⮕',
      '⮐',
      '↕',
      '↔'
    ]
  },
  {
    label: 'glyphFlags',
    glyphs: [
      '⚑',
      '⚐',
      '⚠',
      '⚡',
      '⛔',
      '❗',
      '❓',
      'ℹ',
      '✉',
      '⚙',
      '☎',
      '⏰',
      '⌛',
      '☀',
      '☂',
      '☠',
      '⚓',
      '⚖',
      '⚔',
      '⛏',
      '⚜',
      '☢',
      '☣',
      '♻'
    ]
  },
  {
    label: 'glyphMoney',
    glyphs: [
      '$',
      '€',
      '£',
      '¥',
      '₿',
      '¢',
      '₹',
      '₽',
      '₩',
      '₺',
      '%',
      '‰',
      'Σ',
      'Δ',
      'π',
      '∞',
      '≈',
      '≠',
      '≤',
      '≥',
      '±',
      '√',
      'µ',
      'Ω'
    ]
  },
  {
    label: 'glyphLetters',
    glyphs: [
      'A',
      'B',
      'C',
      'D',
      'E',
      'X',
      'Y',
      'Z',
      '1',
      '2',
      '3',
      '4',
      '5',
      '①',
      '②',
      '③',
      '④',
      '⑤',
      'Ⓐ',
      'Ⓑ',
      'Ⓒ',
      'Ⓧ',
      '⓪',
      '⑩'
    ]
  }
]

export const STAMP_GROUPS = ICON_GROUPS.map((g) => ({ ...g, glyphs: g.glyphs.map(flat) }))

// ---------- Emojis: the library, by big category (tab) and titled section ----------

export interface EmojiSection {
  title: string
  items: string[]
}
export interface EmojiCategory {
  id: string
  icon: string // shown on the tab
  title: string
  sections: EmojiSection[]
}

const e = (s: string): string[] => s.split(' ').filter(Boolean)

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'trading',
    icon: '📈',
    title: 'Trading',
    sections: [
      { title: 'Markets', items: e('📈 📉 📊 💹 🐂 🐻 🦬 🐋 🦈 🐳 🦅 🚀 🌙 🔥 💥 ⚡ 🧊 🌊 🪂 🎢') },
      { title: 'Money', items: e('💰 💵 💴 💶 💷 🪙 💸 💲 🏦 💳 🧾 💎 👑 🏆 🥇 🥈 🥉 🎰 🎲 🧧') },
      {
        title: 'Signals',
        items: e('🎯 👀 💡 🔔 🔕 🔒 🔓 🔑 ⚠️ ❗ ❓ ✅ ❌ ⭕ 🛑 ⛔ 🚫 ✔️ ➕ ➖ 🚩 🏁')
      }
    ]
  },
  {
    id: 'smileys',
    icon: '😀',
    title: 'Smileys',
    sections: [
      { title: 'Happy', items: e('😀 😃 😄 😁 😆 😅 😂 🤣 🙂 😉 😊 😇 🥰 😍 🤩 😘 😎 🤑 🤗 🥳') },
      {
        title: 'Neutral and thinking',
        items: e('🤔 🤨 😐 😑 😶 🙄 😏 😬 🤐 🫡 🫠 🧐 🤓 😴 😪 🤤')
      },
      {
        title: 'Worried and sad',
        items: e('😟 😕 🙁 😮 😲 😳 🥺 😢 😭 😱 😨 😰 😥 😓 😩 😫 😞 😔')
      },
      {
        title: 'Angry and sick',
        items: e('😠 😡 🤬 😤 😈 👿 💀 ☠️ 🤡 👹 👻 👽 🤖 🤒 🤕 🤢 🤮 🥵 🥶 🤯')
      }
    ]
  },
  {
    id: 'people',
    icon: '👍',
    title: 'People',
    sections: [
      {
        title: 'Hands',
        items: e('👍 👎 👏 🙌 🤝 🙏 💪 ✌️ 🤞 👌 🤌 🤙 👋 ✋ 🖐️ 🤚 ☝️ 👆 👇 👈 👉 🫵 👊 ✊ 🫶')
      },
      { title: 'Body', items: e('👀 👁️ 🧠 🫀 👂 👃 👄 🦷 🦴 💋') },
      { title: 'People', items: e('🧑 👨 👩 🧔 👴 👵 👶 🧑‍💻 🧑‍💼 🧑‍🚀 🦸 🦹 🧙 🧛 🧟 🕵️ 💂 👷 🤴 👸') },
      { title: 'Hearts', items: e('❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝') }
    ]
  },
  {
    id: 'nature',
    icon: '🐂',
    title: 'Animals and nature',
    sections: [
      {
        title: 'Mammals',
        items: e('🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐂 🐷 🐗 🐴 🦄 🐺 🦍 🐘 🦏 🦒 🐪 🐫')
      },
      {
        title: 'Birds, reptiles, sea',
        items: e('🐔 🐧 🐦 🦅 🦉 🦆 🦢 🦜 🐢 🐍 🐊 🦖 🐙 🦑 🦀 🐠 🐟 🐬 🐳 🦈')
      },
      { title: 'Insects', items: e('🐝 🐞 🦋 🐛 🐜 🦗 🕷️ 🦂 🦟 🪲') },
      {
        title: 'Plants and weather',
        items: e('🌵 🌲 🌳 🌴 🌱 🍀 🍁 🍂 🌸 🌹 🌻 🌞 🌝 🌙 ⭐ 🌟 ✨ ⚡ ☁️ 🌧️ ⛈️ 🌩️ ❄️ 🌈 🌪️ 🌊 🔥')
      }
    ]
  },
  {
    id: 'food',
    icon: '🍕',
    title: 'Food',
    sections: [
      {
        title: 'Fruits and vegetables',
        items: e('🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🥕 🌽 🌶️ 🥔 🧅')
      },
      {
        title: 'Meals',
        items: e('🍞 🧀 🍳 🥞 🥓 🍔 🍟 🌭 🍕 🌮 🌯 🥗 🍝 🍜 🍣 🍱 🍩 🍪 🎂 🍰 🍫 🍿')
      },
      { title: 'Drinks', items: e('☕ 🍵 🥤 🧃 🍺 🍻 🥂 🍷 🥃 🍸 🍹 🍾 🧉 🥛') }
    ]
  },
  {
    id: 'activities',
    icon: '⚽',
    title: 'Activities',
    sections: [
      { title: 'Sports', items: e('⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🥊 🥋 ⛳ 🏹 🎣 🎿 🏂 🏄 🏊 🚴') },
      { title: 'Games and arts', items: e('🎮 🕹️ 🎲 ♟️ 🧩 🎯 🎳 🎰 🎨 🎭 🎬 🎤 🎧 🎸 🎹 🥁 🎻') },
      { title: 'Celebration', items: e('🎉 🎊 🎈 🎁 🎀 🏆 🏅 🎖️ 🥇 🥈 🥉 🎗️') }
    ]
  },
  {
    id: 'travel',
    icon: '🚀',
    title: 'Travel and places',
    sections: [
      {
        title: 'Vehicles',
        items: e('🚗 🚕 🚌 🏎️ 🚓 🚑 🚒 🚚 🚜 🏍️ 🚲 🚂 🚄 ✈️ 🛫 🛬 🚁 🚀 🛸 ⛵ 🚢 ⚓')
      },
      { title: 'Places', items: e('🏠 🏢 🏦 🏭 🏰 🗽 🗼 🏛️ ⛪ 🕌 🌋 🏔️ 🏝️ 🏜️ 🌍 🌎 🌏 🌐 🗺️') }
    ]
  },
  {
    id: 'objects',
    icon: '💡',
    title: 'Objects',
    sections: [
      { title: 'Tech', items: e('💻 🖥️ ⌨️ 🖱️ 📱 ☎️ 📡 🔋 🔌 💾 💿 📷 🎥 📺 📻 🔭 🔬 🤖') },
      {
        title: 'Office',
        items: e('📌 📍 📎 🖇️ ✂️ 📝 ✏️ 🖊️ 📒 📚 📖 📅 📆 🗂️ 📁 📂 🗃️ 🗑️ 📦 ✉️ 📧 📨')
      },
      { title: 'Tools', items: e('🔨 🛠️ ⚙️ 🔧 🔩 ⛏️ 🧰 🧲 ⚖️ 🔗 ⛓️ 🔍 🔎 🔦 💡 🕯️ 🧯') },
      { title: 'Time', items: e('⌛ ⏳ ⏰ ⏱️ ⏲️ 🕰️ 🕐 🕑 🕒 🕓 🕔 🕕') }
    ]
  },
  {
    id: 'symbols',
    icon: '❗',
    title: 'Symbols',
    sections: [
      {
        title: 'Signs',
        items: e(
          '✅ ❌ ❎ ⭕ ✔️ ✖️ ➕ ➖ ➗ ❗ ❕ ❓ ❔ ‼️ ⁉️ 💯 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟥 🟧 🟨 🟩 🟦 🟪'
        )
      },
      {
        title: 'Arrows',
        items: e('⬆️ ⬇️ ⬅️ ➡️ ↗️ ↘️ ↙️ ↖️ ↕️ ↔️ 🔄 🔃 🔁 🔂 ⏫ ⏬ ⏩ ⏪ ▶️ ⏸️ ⏹️ 🔼 🔽')
      },
      {
        title: 'Warning and info',
        items: e('⚠️ 🚸 ⛔ 🚫 ☢️ ☣️ ♻️ ℹ️ 🆗 🆕 🆒 🆓 🔝 🔙 🔜 🔔 🔕 📣 📢')
      },
      // the colored versions of the flat icons not listed elsewhere
      {
        title: 'Cards and marks',
        items: e('♠️ ♣️ ♥️ ♦️ ✖️ ✳️ ✴️ ☑️ ☯️ ◀️ ▪️ ▫️ ⤴️ ⤵️ ☀️ ☂️ ⚔️ ⚜️')
      },
      { title: 'Flags', items: e('🏁 🚩 🎌 🏴 🏳️ 🏳️‍🌈 🇨🇦 🇺🇸 🇬🇧 🇫🇷 🇩🇪 🇯🇵 🇨🇳 🇪🇺') }
    ]
  }
]
