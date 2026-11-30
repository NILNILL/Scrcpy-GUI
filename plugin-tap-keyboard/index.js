'use strict'

// Tap Keyboard — external plugin for Scrcpy-GUI.
// It renders translucent key balls over the mirrored screen and sends Android
// key events through the host's control channel. The plugin runs on the PC.

const PLUGIN_ID = 'tap-keyboard'

const STRINGS = {
  'zh-CN': {
    panel: '键盘按键',
    quickAdd: '快速添加',
    adjust: '编辑全部',
    editAll: '编辑全部',
    manage: '管理方案',
    close: '关闭',
    scheme: '按键方案',
    hint: '点击悬浮球触摸对应位置，长按保持按下',
    bridge: '实体键盘映射',
    focus: '聚焦键盘',
    focused: '键盘已聚焦',
    capture: '请按下键盘上的按键',
    captureHint: 'Esc 取消',
    unsupported: '不支持这个按键',
    size: '悬浮球大小',
    confirm: '确认',
    save: '保存',
    addKey: '添加按键',
    cancel: '取消',
    noKeys: '还没有按键，点击快速添加',
    defaultScheme: '默认方案',
    addScheme: '新增方案',
    duplicate: '复制',
    rename: '方案名称',
    delete: '删除',
    exportScheme: '导出方案',
    importScheme: '导入方案',
    exportDone: '方案已导出',
    importDone: '方案已导入',
    invalidFile: '不是有效的按键映射文件',
    keys: '按键列表',
    position: '位置',
    devices: '已记忆的手机',
    noDevices: '连接手机后会自动记忆',
    lastSeen: '上次连接',
    forget: '忘记',
    settingsHint: '在设备画面中点击「快速添加」，按下键盘按键后拖动位置，在悬浮球右侧调整大小和不透明度，确认保存；横竖屏可分别布局。',
    key: '按键',
    sizeShort: '大小',
    opacity: '不透明度',
    portrait: '竖屏',
    landscape: '横屏'
  },
  'zh-TW': {
    panel: '鍵盤按鍵',
    quickAdd: '快速新增',
    adjust: '編輯全部',
    editAll: '編輯全部',
    manage: '管理方案',
    close: '關閉',
    scheme: '按鍵方案',
    hint: '點擊懸浮球觸摸對應位置，長按保持按下',
    bridge: '實體鍵盤映射',
    focus: '聚焦鍵盤',
    focused: '鍵盤已聚焦',
    capture: '請按下鍵盤上的按鍵',
    captureHint: 'Esc 取消',
    unsupported: '不支援這個按鍵',
    size: '懸浮球大小',
    confirm: '確認',
    save: '儲存',
    addKey: '新增按鍵',
    cancel: '取消',
    noKeys: '尚無按鍵，點擊快速新增',
    defaultScheme: '預設方案',
    addScheme: '新增方案',
    duplicate: '複製',
    rename: '方案名稱',
    delete: '刪除',
    exportScheme: '匯出方案',
    importScheme: '匯入方案',
    exportDone: '方案已匯出',
    importDone: '方案已匯入',
    invalidFile: '不是有效的按鍵映射檔案',
    keys: '按鍵列表',
    position: '位置',
    devices: '已記憶的手機',
    noDevices: '連接手機後會自動記憶',
    lastSeen: '上次連接',
    forget: '忘記',
    settingsHint: '在裝置畫面中點擊「快速新增」，按下鍵盤按鍵後拖動位置，在懸浮球右側調整大小和不透明度，確認儲存；橫直向可分別配置。',
    key: '按鍵',
    sizeShort: '大小',
    opacity: '不透明度',
    portrait: '直向',
    landscape: '橫向'
  },
  en: {
    panel: 'Tap Keyboard',
    quickAdd: 'Quick add',
    adjust: 'Edit all',
    editAll: 'Edit all',
    manage: 'Schemes',
    close: 'Close',
    scheme: 'Key scheme',
    hint: 'Click to touch the mapped position; hold to keep touching',
    bridge: 'Physical keyboard',
    focus: 'Focus keyboard',
    focused: 'Keyboard focused',
    capture: 'Press a key on your keyboard',
    captureHint: 'Esc to cancel',
    unsupported: 'That key is not supported',
    size: 'Key size',
    confirm: 'Confirm',
    save: 'Save',
    addKey: 'Add key',
    cancel: 'Cancel',
    noKeys: 'No keys yet. Use Quick add.',
    defaultScheme: 'Default scheme',
    addScheme: 'New scheme',
    duplicate: 'Duplicate',
    rename: 'Scheme name',
    delete: 'Delete',
    exportScheme: 'Export scheme',
    importScheme: 'Import scheme',
    exportDone: 'Scheme exported',
    importDone: 'Scheme imported',
    invalidFile: 'Not a valid key mapping file',
    keys: 'Keys',
    position: 'Position',
    devices: 'Remembered devices',
    noDevices: 'Devices are remembered after connecting',
    lastSeen: 'Last seen',
    forget: 'Forget',
    settingsHint: 'On a device page choose Quick add, press a keyboard key, drag it, then use the controls beside the ball to set size and opacity. Portrait and landscape layouts are separate.',
    key: 'Key',
    sizeShort: 'Size',
    opacity: 'Opacity',
    portrait: 'Portrait',
    landscape: 'Landscape'
  }
}

const DIGIT_CODES = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
const SPECIAL_CODES = {
  Enter: 66,
  Backspace: 67,
  Tab: 61,
  Escape: 111,
  ' ': 62,
  ArrowUp: 19,
  ArrowDown: 20,
  ArrowLeft: 21,
  ArrowRight: 22,
  Delete: 112,
  Home: 122,
  End: 123,
  PageUp: 92,
  PageDown: 93,
  '-': 69,
  '=': 70,
  ',': 55,
  '.': 56,
  '/': 76,
  ';': 74
}
for (let i = 1; i <= 12; i += 1) SPECIAL_CODES[`F${i}`] = 131 + i - 1

function makeId(prefix) {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function defaultData() {
  return {
    schemes: [{ id: 'default', name: 'Default', portrait: [], landscape: [], updatedAt: 0 }],
    selectedSchemeId: 'default',
    deviceSchemes: {},
    knownDevices: {}
  }
}

function normalizeButtons(list) {
  const buttons = []
  const buttonIds = new Set()
  for (const button of Array.isArray(list) ? list.slice(0, 60) : []) {
    if (!button || typeof button !== 'object') continue
    const buttonId = typeof button.id === 'string' && button.id ? button.id.slice(0, 64) : ''
    const keyCode = Number(button.keyCode)
    if (!buttonId || buttonIds.has(buttonId) || !Number.isInteger(keyCode) || keyCode <= 0) continue
    buttonIds.add(buttonId)
    buttons.push({
      id: buttonId,
      label: typeof button.label === 'string' && button.label.trim() ? button.label.trim().slice(0, 12) : '?',
      keyCode,
      x: clamp(Number(button.x) || 0.5, 0.02, 0.98),
      y: clamp(Number(button.y) || 0.5, 0.02, 0.98),
      size: clamp(Number(button.size) || 46, 32, 104),
      opacity: clamp(Number(button.opacity) || 0.76, 0.2, 1)
    })
  }
  return buttons
}

function normalize(raw) {
  const out = defaultData()
  if (!raw || typeof raw !== 'object') return out
  const schemes = []
  const ids = new Set()
  const rawSchemes = Array.isArray(raw.schemes) ? raw.schemes.slice(0, 30) : []
  for (const scheme of rawSchemes) {
    if (!scheme || typeof scheme !== 'object') continue
    const id = typeof scheme.id === 'string' && scheme.id ? scheme.id.slice(0, 64) : ''
    if (!id || ids.has(id)) continue
    ids.add(id)
    let portrait = normalizeButtons(scheme.portrait)
    let landscape = normalizeButtons(scheme.landscape)
    // Migration from 1.1.0's first keyboard plugin: one shared list.
    if (Array.isArray(scheme.buttons)) {
      const legacy = normalizeButtons(scheme.buttons)
      if (portrait.length === 0 && landscape.length === 0) {
        portrait = legacy.map((button) => ({ ...button }))
        landscape = legacy.map((button) => ({ ...button, id: makeId('key') }))
      }
    }
    schemes.push({
      id,
      name: typeof scheme.name === 'string' && scheme.name.trim() ? scheme.name.trim().slice(0, 40) : 'Scheme',
      portrait,
      landscape,
      updatedAt: Number(scheme.updatedAt) || 0
    })
  }
  if (schemes.length === 0) schemes.push(out.schemes[0])
  out.schemes = schemes
  const schemeIds = new Set(schemes.map((scheme) => scheme.id))
  out.selectedSchemeId = schemeIds.has(raw.selectedSchemeId) ? raw.selectedSchemeId : schemes[0].id
  if (raw.deviceSchemes && typeof raw.deviceSchemes === 'object') {
    for (const [key, value] of Object.entries(raw.deviceSchemes)) {
      if (typeof value === 'string' && schemeIds.has(value)) out.deviceSchemes[key.slice(0, 128)] = value
    }
  }
  if (raw.knownDevices && typeof raw.knownDevices === 'object') {
    for (const [key, value] of Object.entries(raw.knownDevices)) {
      if (!value || typeof value !== 'object') continue
      out.knownDevices[key.slice(0, 128)] = {
        name: typeof value.name === 'string' ? value.name.slice(0, 80) : key,
        lastSeen: Number(value.lastSeen) || 0
      }
    }
  }
  return out
}

function buttonsFor(scheme, orientation) {
  return orientation === 'landscape' ? scheme.landscape : scheme.portrait
}

function deviceOrientation(ctx) {
  return ctx.session.width >= ctx.session.height ? 'landscape' : 'portrait'
}

function activeScheme(data, deviceKey) {
  const mapped = deviceKey ? data.deviceSchemes[deviceKey] : undefined
  return data.schemes.find((scheme) => scheme.id === mapped) || data.schemes.find((scheme) => scheme.id === data.selectedSchemeId) || data.schemes[0]
}

function keyInfo(event) {
  const key = event.key
  if (!key) return null
  if (key.length === 1) {
    if (key >= 'a' && key <= 'z') return { label: key.toUpperCase(), keyCode: 29 + key.charCodeAt(0) - 97 }
    if (key >= 'A' && key <= 'Z') return { label: key, keyCode: 29 + key.charCodeAt(0) - 65 }
    if (key >= '0' && key <= '9') return { label: key, keyCode: DIGIT_CODES[Number(key)] }
    if (SPECIAL_CODES[key]) return { label: key, keyCode: SPECIAL_CODES[key] }
    return null
  }
  if (SPECIAL_CODES[key]) return { label: key === ' ' ? 'Space' : key, keyCode: SPECIAL_CODES[key] }
  return null
}

function t(ctx, key) {
  const lang = (ctx.locale || 'zh-CN').toLowerCase().includes('zh')
    ? ctx.locale.toLowerCase().includes('tw') || ctx.locale.toLowerCase().includes('hk') ? 'zh-TW' : 'zh-CN'
    : 'en'
  return (STRINGS[lang] && STRINGS[lang][key]) || STRINGS['zh-CN'][key] || key
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function button(className, text) {
  const node = el('button', className, text)
  node.type = 'button'
  return node
}

const PLUGIN_CSS = `
.tk-root{position:absolute;inset:0;z-index:20;pointer-events:none;font-family:'Segoe UI Variable Text','Segoe UI','Microsoft YaHei UI',system-ui,sans-serif}
.tk-chip{position:absolute;top:8px;right:8px;display:inline-flex;align-items:center;gap:5px;height:27px;padding:0 9px;border-radius:999px;border:1px solid rgba(255,255,255,.18);background:rgba(7,11,19,.58);color:rgba(239,244,255,.88);font-size:9.5px;font-weight:600;letter-spacing:.02em;backdrop-filter:blur(8px);pointer-events:auto;cursor:pointer;transition:background .16s ease,color .16s ease}
.tk-chip:hover{background:rgba(7,11,19,.82);color:#fff}
.tk-chip.focused{border-color:color-mix(in srgb,var(--accent,#4c8dff) 65%,transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent,#4c8dff) 20%,transparent)}
.tk-panel{position:absolute;top:41px;right:8px;width:252px;max-height:calc(100% - 50px);overflow:auto;padding:11px;border-radius:13px;border:1px solid rgba(255,255,255,.14);background:rgba(12,17,27,.9);color:#e8edf8;box-shadow:0 18px 40px rgba(0,0,0,.42);backdrop-filter:blur(14px);pointer-events:auto;display:none}
.tk-panel.open{display:block}
.tk-panel-title{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;font-weight:650;margin-bottom:9px}
.tk-x{width:24px;height:24px;border:0;border-radius:7px;background:rgba(255,255,255,.06);color:rgba(255,255,255,.7);cursor:pointer}
.tk-x:hover{background:rgba(255,255,255,.12);color:#fff}
.tk-field{display:flex;flex-direction:column;gap:4px;margin-bottom:8px}
.tk-label{font-size:8.5px;letter-spacing:.04em;color:rgba(226,234,255,.5);text-transform:uppercase}
.tk-select,.tk-input{width:100%;height:29px;padding:0 8px;border-radius:7px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);color:#e8edf8;font-size:10.5px;outline:none}
.tk-select option{background:#151b26;color:#e8edf8}
.tk-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:29px;padding:0 10px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.07);color:#e8edf8;font-size:10.5px;font-weight:600;cursor:pointer}
.tk-btn:hover{background:rgba(255,255,255,.13)}
.tk-btn.primary{background:var(--accent-gradient,#4c8dff);border-color:transparent;color:#fff}
.tk-btn.primary:hover{filter:brightness(1.06)}
.tk-btn.active{border-color:color-mix(in srgb,var(--accent,#4c8dff) 55%,transparent);background:color-mix(in srgb,var(--accent,#4c8dff) 22%,transparent);color:#fff}
.tk-actions{display:flex;flex-direction:column;gap:6px;margin-top:9px}
.tk-check{display:flex;align-items:center;gap:6px;margin-top:8px;color:rgba(226,234,255,.72);font-size:9.5px;cursor:pointer;user-select:none}
.tk-check input{accent-color:var(--accent,#4c8dff);width:13px;height:13px;margin:0}
.tk-hint{margin-top:8px;color:rgba(226,234,255,.42);font-size:8.8px;line-height:1.5}
.tk-balls{position:absolute;inset:0;pointer-events:none}
.tk-ball{position:absolute;transform:translate(-50%,-50%);border-radius:50%;display:grid;place-items:center;padding:0;color:#fff;font-weight:700;background:color-mix(in srgb,var(--accent,#4c8dff) 40%,rgba(8,13,24,.35));border:1px solid rgba(255,255,255,.5);box-shadow:0 8px 18px -7px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.32);backdrop-filter:blur(5px);opacity:var(--tk-opacity,.76);pointer-events:auto;cursor:pointer;user-select:none;touch-action:none;transition:transform .12s ease,background .12s ease,filter .12s ease}
.tk-ball:hover{transform:translate(-50%,-50%) scale(1.06);filter:brightness(1.12)}
.tk-ball.pressed{opacity:1;transform:translate(-50%,-50%) scale(.9);background:color-mix(in srgb,var(--accent,#4c8dff) 72%,rgba(8,13,24,.2))}
.tk-ball.editing{opacity:var(--tk-opacity,.76);border-style:dashed;border-color:rgba(255,255,255,.85);cursor:grab}
.tk-ball.selected{box-shadow:0 0 0 3px rgba(255,255,255,.25),0 8px 18px -7px rgba(0,0,0,.65)}
.tk-ball.dragging{cursor:grabbing;transform:translate(-50%,-50%) scale(1.08)}
.tk-size-handle{position:absolute;display:none;width:14px;height:14px;border-radius:50%;transform:translate(-50%,-50%);border:1px solid rgba(255,255,255,.7);background:rgba(255,255,255,.22);box-shadow:0 2px 8px rgba(0,0,0,.35);pointer-events:auto;cursor:ew-resize;z-index:6;touch-action:none}
.tk-size-handle::after{content:'↔';position:absolute;inset:0;display:grid;place-items:center;font-size:8px;color:#fff}
.tk-size-handle.dragging{background:var(--accent,#4c8dff);transform:translate(-50%,-50%) scale(1.18)}
.tk-ball-controls{position:absolute;z-index:5;width:110px;padding:6px 7px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(7,11,19,.9);color:#eef3ff;box-shadow:0 12px 28px rgba(0,0,0,.4);backdrop-filter:blur(10px);display:none;pointer-events:auto}
.tk-ball-controls.open{display:flex;flex-direction:column;gap:4px}
.tk-control-row{display:flex;align-items:center;gap:4px}
.tk-control-label{width:36px;flex:none;font-size:8px;color:rgba(226,234,255,.55)}
.tk-ball-controls .tk-range{flex:1;width:auto}
.tk-editbar{position:absolute;top:8px;left:50%;transform:translateX(-50%);display:none;align-items:center;gap:8px;padding:6px 7px 6px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(7,11,19,.82);color:#eef3ff;font-size:9.5px;white-space:nowrap;backdrop-filter:blur(10px);pointer-events:auto;z-index:8}
.tk-editbar.open{display:flex}
.tk-range{width:78px;accent-color:var(--accent,#4c8dff)}
.tk-editbtn{height:24px;padding:0 8px;border-radius:7px;border:1px solid rgba(255,255,255,.13);background:rgba(255,255,255,.08);color:#eef3ff;font-size:9.5px;font-weight:600;cursor:pointer}
.tk-editbtn.primary{background:var(--accent-gradient,#4c8dff);border-color:transparent}
.tk-capture{position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;gap:8px;background:rgba(5,8,14,.58);backdrop-filter:blur(3px);color:#f2f5ff;pointer-events:auto;z-index:4;cursor:pointer}
.tk-capture.open{display:flex}
.tk-capture-title{font-size:14px;font-weight:650}
.tk-capture-hint{font-size:10px;color:rgba(242,245,255,.55)}
.tk-settings{display:flex;flex-direction:column;gap:12px}
.tk-card{padding:14px 16px;border-radius:14px;border:1px solid var(--line);background:var(--surface-solid);box-shadow:var(--shadow-sm)}
.tk-card-title{font-size:12px;font-weight:650;margin-bottom:9px;display:flex;align-items:center;gap:6px}
.tk-scheme-toolbar{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.tk-orientation{display:inline-flex;gap:3px;padding:3px;border-radius:9px;background:var(--surface-2);border:1px solid var(--line);margin-top:10px}
.tk-orientation-tab{height:26px;padding:0 11px;border:0;border-radius:6px;background:transparent;color:var(--muted);font-size:10px;font-weight:600;cursor:pointer}
.tk-orientation-tab.active{background:var(--surface-solid);color:var(--accent-ink);box-shadow:var(--shadow-sm)}
.tk-scheme-toolbar .tk-select{width:170px;flex:none}
.tk-scheme-toolbar .tk-input{flex:1;min-width:120px}
.tk-light-btn{height:30px;padding:0 9px;border-radius:8px;border:1px solid var(--line);background:var(--surface-2);color:var(--text-soft);font-size:10px;font-weight:600;cursor:pointer}
.tk-light-btn:hover{border-color:var(--accent);color:var(--accent-ink)}
.tk-key-list{display:flex;flex-direction:column;gap:6px;margin-top:10px}
.tk-key-row{display:flex;align-items:center;gap:6px;padding:7px 9px;border-radius:9px;border:1px solid var(--line);background:var(--surface-2)}
.tk-key-row .tk-range{width:66px}
.tk-key-slider-label{font-size:8.5px;color:var(--muted);flex:none}
.tk-key-badge{width:30px;height:30px;flex:none;border-radius:50%;display:grid;place-items:center;background:var(--accent-gradient);color:#fff;font-size:12px;font-weight:700}
.tk-key-label{width:76px;height:30px;padding:0 7px;border-radius:7px;border:1px solid var(--line);background:var(--surface-solid);color:var(--text);font-size:11px;outline:none}
.tk-key-pos{flex:1;color:var(--muted);font-size:9.5px;font-variant-numeric:tabular-nums}
.tk-device-list{display:flex;flex-direction:column;gap:7px;margin-top:9px}
.tk-device-row{display:flex;align-items:center;gap:8px;padding:8px 9px;border-radius:9px;border:1px solid var(--line);background:var(--surface-2)}
.tk-device-copy{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.tk-device-copy strong{font-size:11px;color:var(--text);font-weight:600}
.tk-device-copy span{font-size:9px;color:var(--muted)}
.tk-device-row .tk-select{width:150px;height:29px;flex:none}
.tk-empty{padding:8px 0;color:var(--muted);font-size:10.5px}
.tk-tip{color:var(--muted);font-size:9.5px;line-height:1.5;margin-top:8px}
.tk-settings .tk-select,.tk-settings .tk-input{background:var(--surface-solid);color:var(--text);border-color:var(--line)}
.tk-settings .tk-select option{background:var(--surface-solid);color:var(--text)}
.tk-settings .tk-select:focus,.tk-settings .tk-input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-softer)}

.tk-danger{color:var(--danger);border-color:color-mix(in srgb,var(--danger) 25%,var(--line))}
`

function mountOverlay(ctx, api) {
  const deviceKey = ctx.session.deviceKey || ctx.session.serial
  const deviceName = ctx.session.deviceName || ctx.session.serial
  const orientation = deviceOrientation(ctx)
  let data = normalize(ctx.getData())
  let scheme = activeScheme(data, deviceKey)
  let editing = null
  let captureHandler = null
  let panelOpen = false
  let bridgeEnabled = true
  let keyboardFocused = ctx.isActive()
  const pressedTouches = new Map()
  let nextPointerId = 1
  function allocatePointerId() {
    const id = nextPointerId
    nextPointerId = nextPointerId >= 64 ? 1 : nextPointerId + 1
    return id
  }

  const root = el('div', 'tk-root')
  const balls = el('div', 'tk-balls')
  const chip = button('tk-chip', '⌨ ' + t(ctx, 'panel'))
  const panel = el('div', 'tk-panel')
  const editbar = el('div', 'tk-editbar')
  const capture = el('div', 'tk-capture')
  const ballControls = el('div', 'tk-ball-controls')
  const sizeHandle = el('div', 'tk-size-handle')
  root.append(balls, chip, panel, editbar, capture, ballControls, sizeHandle)
  ctx.container.appendChild(root)

  function currentButtons() {
    return buttonsFor(scheme, orientation)
  }

  function seedOrientation() {
    if (currentButtons().length > 0) return
    const other = buttonsFor(scheme, orientation === 'landscape' ? 'portrait' : 'landscape')
    if (other.length === 0) return
    scheme[orientation] = other.map((button) => ({ ...button, id: makeId('key') }))
    scheme.updatedAt = Date.now()
    void save()
  }

  // Remember this phone and its scheme.
  const known = data.knownDevices[deviceKey]
  let changed = false
  if (!data.deviceSchemes[deviceKey]) {
    data.deviceSchemes[deviceKey] = data.selectedSchemeId
    changed = true
  }
  if (!known || Date.now() - known.lastSeen > 60000) {
    data.knownDevices[deviceKey] = { name: deviceName, lastSeen: Date.now() }
    changed = true
  }
  if (changed) ctx.saveData(data)
  seedOrientation()

  function save() {
    return ctx.saveData(data)
  }

  function persistAndRender() {
    void save()
    renderBalls()
  }

  function selectScheme(schemeId) {
    const next = data.schemes.find((item) => item.id === schemeId)
    if (!next) return
    scheme = next
    data.selectedSchemeId = next.id
    data.deviceSchemes[deviceKey] = next.id
    persistAndRender()
  }

  function currentEditButton() {
    return editing ? editing.buttons.find((item) => item.id === editing.selectedId) || editing.buttons[0] : null
  }

  function applyBallStyle(key, node) {
    if (!node) return
    node.style.width = `${key.size}px`
    node.style.height = `${key.size}px`
    node.style.fontSize = `${Math.max(12, Math.round(key.size * 0.34))}px`
    node.style.setProperty('--tk-opacity', String(key.opacity))
  }

  function selectedBallNode() {
    const current = currentEditButton()
    return current ? balls.querySelector(`[data-key-id="${CSS.escape(current.id)}"]`) : null
  }

  function positionBallControls() {
    const current = currentEditButton()
    const node = selectedBallNode()
    if (!editing || !current || !node) {
      ballControls.classList.remove('open')
      return
    }
    const area = balls.getBoundingClientRect()
    const nodeRect = node.getBoundingClientRect()
    const stage = ctx.container.parentElement?.parentElement?.getBoundingClientRect() || area
    const width = 110
    const height = 62
    const minLeft = stage.left + 4
    const maxLeft = stage.right - width - 4
    const minTop = stage.top + 4
    const maxTop = stage.bottom - height - 4
    // Prefer the right side of the ball, including the letterbox area beside
    // the video. If neither side fits, place the card below/above the ball.
    let left = nodeRect.right + 24
    let top = clamp(nodeRect.top - 14, minTop, Math.max(minTop, maxTop))
    if (left > maxLeft) {
      const alternate = nodeRect.left - width - 24
      if (alternate >= minLeft) {
        left = alternate
      } else {
        left = clamp(nodeRect.left + nodeRect.width / 2 - width / 2, minLeft, Math.max(minLeft, maxLeft))
        top = nodeRect.bottom + 8
        if (top > maxTop) top = Math.max(minTop, nodeRect.top - height - 8)
      }
    }
    // Never cover the confirm/cancel bar.
    const bar = editbar.getBoundingClientRect()
    if (bar.height > 0 && top < bar.bottom + 4 && top + height > bar.top && left < bar.right && left + width > bar.left) {
      top = clamp(bar.bottom + 4, minTop, Math.max(minTop, maxTop))
    }
    ballControls.style.left = `${left - area.left}px`
    ballControls.style.top = `${top - area.top}px`
    ballControls.classList.add('open')
  }

  function applySize(text) {
    const button = currentEditButton()
    if (!button) return
    button.size = clamp(Number(text) || button.size, 32, 104)
    applyBallStyle(button, selectedBallNode())
    renderSizeHandle()
    positionBallControls()
  }

  function applyOpacity(text) {
    const button = currentEditButton()
    if (!button) return
    button.opacity = clamp(Number(text) / 100 || button.opacity, 0.2, 1)
    applyBallStyle(button, selectedBallNode())
  }

  function renderSizeHandle() {
    const button = currentEditButton()
    if (!editing || !button) {
      sizeHandle.style.display = 'none'
      return
    }
    sizeHandle.style.display = 'block'
    sizeHandle.style.left = `calc(${button.x * 100}% + ${button.size / 2 + 7}px)`
    sizeHandle.style.top = `${button.y * 100}%`
    sizeHandle.title = t(ctx, 'sizeShort')
  }

  let sizeDrag = null
  sizeHandle.addEventListener('pointerdown', (event) => {
    const button = currentEditButton()
    if (!button) return
    event.preventDefault()
    event.stopPropagation()
    sizeHandle.setPointerCapture(event.pointerId)
    sizeDrag = { startX: event.clientX, startSize: button.size }
    sizeHandle.classList.add('dragging')
    ctx.focus()
  })
  sizeHandle.addEventListener('pointermove', (event) => {
    if (!sizeDrag) return
    const button = currentEditButton()
    if (!button) return
    button.size = clamp(sizeDrag.startSize + (event.clientX - sizeDrag.startX), 32, 104)
    applyBallStyle(button, selectedBallNode())
    const slider = ballControls.querySelector('.tk-range')
    if (slider) slider.value = String(button.size)
    renderSizeHandle()
    positionBallControls()
  })
  const endSizeDrag = () => {
    sizeDrag = null
    sizeHandle.classList.remove('dragging')
  }
  sizeHandle.addEventListener('pointerup', endSizeDrag)
  sizeHandle.addEventListener('pointercancel', endSizeDrag)

  function renderBallControls() {
    ballControls.innerHTML = ''
    const current = currentEditButton()
    if (!editing || !current) {
      ballControls.classList.remove('open')
      return
    }
    const sizeRow = el('div', 'tk-control-row')
    sizeRow.appendChild(el('span', 'tk-control-label', t(ctx, 'sizeShort')))
    const size = document.createElement('input')
    size.type = 'range'
    size.min = '32'
    size.max = '104'
    size.step = '2'
    size.value = String(current.size)
    size.className = 'tk-range'
    size.addEventListener('input', () => applySize(size.value))
    sizeRow.appendChild(size)
    const opacityRow = el('div', 'tk-control-row')
    opacityRow.appendChild(el('span', 'tk-control-label', t(ctx, 'opacity')))
    const opacity = document.createElement('input')
    opacity.type = 'range'
    opacity.min = '20'
    opacity.max = '100'
    opacity.step = '1'
    opacity.value = String(Math.round(current.opacity * 100))
    opacity.className = 'tk-range'
    opacity.addEventListener('input', () => applyOpacity(opacity.value))
    opacityRow.appendChild(opacity)
    ballControls.append(sizeRow, opacityRow)
    requestAnimationFrame(positionBallControls)
  }

  function renderEditBar() {
    editbar.innerHTML = ''
    if (!editing) {
      editbar.classList.remove('open')
      ballControls.classList.remove('open')
      return
    }
    const current = currentEditButton()
    if (current) editing.selectedId = current.id
    const cancel = button('tk-editbtn', t(ctx, 'cancel'))
    cancel.addEventListener('click', () => {
      editing = null
      renderEditBar()
      renderBalls()
    })
    const saveButton = button('tk-editbtn primary', t(ctx, 'save'))
    saveButton.addEventListener('click', () => {
      if (!editing) return
      const target = data.schemes.find((item) => item.id === scheme.id)
      if (target) {
        target[orientation] = editing.buttons
        target.updatedAt = Date.now()
      }
      editing = null
      renderEditBar()
      renderBalls()
      void save()
    })
    const addKey = button('tk-editbtn', '+ ' + t(ctx, 'addKey'))
    addKey.addEventListener('click', () => startCapture())
    editbar.append(addKey, cancel, saveButton)
    editbar.classList.add('open')
    renderBallControls()
    renderSizeHandle()
  }

  function beginEdit(buttons, selectedId) {
    editing = { buttons: buttons.map((item) => ({ ...item })), selectedId: selectedId || buttons[0]?.id }
    renderEditBar()
    renderBalls()
  }

  function startCapture() {
    if (captureHandler) return
    panelOpen = false
    renderPanel()
    capture.innerHTML = ''
    const title = el('div', 'tk-capture-title', t(ctx, 'capture'))
    const hint = el('div', 'tk-capture-hint', t(ctx, 'captureHint'))
    capture.append(title, hint)
    capture.classList.add('open')
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        stopCapture()
        return
      }
      const info = keyInfo(event)
      if (!info) return
      event.preventDefault()
      event.stopPropagation()
      const draft = {
        id: makeId('key'),
        label: info.label,
        keyCode: info.keyCode,
        x: 0.5,
        y: 0.5,
        size: 46,
        opacity: 0.76
      }
      stopCapture()
      if (editing) {
        editing.buttons.push(draft)
        editing.selectedId = draft.id
        renderEditBar()
        renderBalls()
      } else {
        beginEdit([draft], draft.id)
      }
    }
    captureHandler = onKey
    window.addEventListener('keydown', captureHandler, true)
    capture.addEventListener('pointerdown', stopCapture)
  }

  function stopCapture() {
    if (captureHandler) window.removeEventListener('keydown', captureHandler, true)
    captureHandler = null
    capture.classList.remove('open')
    capture.innerHTML = ''
  }

  function renderBalls() {
    balls.innerHTML = ''
    const list = editing ? editing.buttons : currentButtons()
    for (const key of list) {
      const node = button(
        'tk-ball' + (editing ? ' editing' : '') + (editing && editing.selectedId === key.id ? ' selected' : ''),
        key.label
      )
      node.dataset.keyId = key.id
      node.style.left = `${key.x * 100}%`
      node.style.top = `${key.y * 100}%`
      applyBallStyle(key, node)
      node.addEventListener('contextmenu', (event) => event.preventDefault())
      let pressed = false
      let activePointerId = null
      let dragging = false
      let start = null
      node.addEventListener('pointerdown', (event) => {
        event.preventDefault()
        event.stopPropagation()
        node.setPointerCapture(event.pointerId)
        keyboardFocused = true
        ctx.focus()
        if (editing) {
          editing.selectedId = key.id
          for (const other of balls.querySelectorAll('.tk-ball')) other.classList.remove('selected')
          node.classList.add('selected')
          dragging = true
          start = {
            pointerX: event.clientX,
            pointerY: event.clientY,
            x: key.x,
            y: key.y
          }
          node.classList.add('dragging')
          renderEditBar()
          return
        }
        pressed = true
        activePointerId = allocatePointerId()
        node.classList.add('pressed')
        ctx.sendTouch(key.x, key.y, 'down', activePointerId)
      })
      node.addEventListener('pointermove', (event) => {
        if (!editing || !dragging || !start) return
        const rect = balls.getBoundingClientRect()
        if (!rect.width || !rect.height) return
        const dx = (event.clientX - start.pointerX) / rect.width
        const dy = (event.clientY - start.pointerY) / rect.height
        key.x = clamp(start.x + dx, 0.02, 0.98)
        key.y = clamp(start.y + dy, 0.02, 0.98)
        node.style.left = `${key.x * 100}%`
        node.style.top = `${key.y * 100}%`
        positionBallControls()
        renderSizeHandle()
      })
      const end = () => {
        if (editing) {
          dragging = false
          start = null
          node.classList.remove('dragging')
          return
        }
        if (pressed) {
          ctx.sendTouch(key.x, key.y, 'up', activePointerId ?? -1)
          pressed = false
          activePointerId = null
          node.classList.remove('pressed')
        }
      }
      node.addEventListener('pointerup', end)
      node.addEventListener('pointercancel', end)
      balls.appendChild(node)
    }
    renderEditBar()
  }

  function renderPanel() {
    panel.innerHTML = ''
    panel.classList.toggle('open', panelOpen)
    if (!panelOpen) return
    const head = el('div', 'tk-panel-title')
    const title = el('span', '', t(ctx, 'panel'))
    const close = button('tk-x', '×')
    close.addEventListener('click', () => {
      panelOpen = false
      renderPanel()
    })
    head.append(title, close)
    panel.appendChild(head)

    const schemeField = el('div', 'tk-field')
    schemeField.appendChild(el('div', 'tk-label', t(ctx, 'scheme')))
    const select = document.createElement('select')
    select.className = 'tk-select'
    for (const item of data.schemes) {
      const option = document.createElement('option')
      option.value = item.id
      option.textContent = item.name
      if (item.id === scheme.id) option.selected = true
      select.appendChild(option)
    }
    select.addEventListener('change', () => selectScheme(select.value))
    schemeField.appendChild(select)
    panel.appendChild(schemeField)

    const actions = el('div', 'tk-actions')
    const focus = button('tk-btn' + (keyboardFocused ? ' active' : ''), (keyboardFocused ? '● ' : '⌨ ') + t(ctx, keyboardFocused ? 'focused' : 'focus'))
    focus.addEventListener('click', () => {
      keyboardFocused = true
      ctx.focus()
      renderPanel()
    })
    const add = button('tk-btn primary', '+ ' + t(ctx, 'quickAdd'))
    add.addEventListener('click', startCapture)
    const adjust = button('tk-btn', '✎ ' + t(ctx, 'editAll'))
    adjust.addEventListener('click', () => {
      panelOpen = false
      renderPanel()
      beginEdit(currentButtons(), currentButtons()[0]?.id)
    })
    const manage = button('tk-btn', '⚙ ' + t(ctx, 'manage'))
    manage.addEventListener('click', () => {
      panelOpen = false
      renderPanel()
      ctx.openSettings()
    })
    actions.append(focus, add, adjust, manage)
    panel.appendChild(actions)

    const bridgeRow = el('label', 'tk-check')
    const bridgeBox = document.createElement('input')
    bridgeBox.type = 'checkbox'
    bridgeBox.checked = bridgeEnabled
    bridgeBox.addEventListener('change', () => {
      bridgeEnabled = bridgeBox.checked
      releaseAll()
    })
    bridgeRow.append(bridgeBox, el('span', '', t(ctx, 'bridge')))
    panel.appendChild(bridgeRow)
    panel.appendChild(el('div', 'tk-hint', t(ctx, 'hint')))
    if (currentButtons().length === 0) panel.appendChild(el('div', 'tk-hint', t(ctx, 'noKeys')))
  }

  chip.addEventListener('click', () => {
    if (editing || captureHandler) return
    keyboardFocused = true
    ctx.focus()
    chip.classList.add('focused')
    panelOpen = !panelOpen
    renderPanel()
  })

  function canBridge(event) {
    if (!bridgeEnabled || !ctx.isActive() || editing || captureHandler) return false
    if (event.ctrlKey || event.altKey || event.metaKey) return false
    if (!document.querySelector('.stage, .detached-root')) return false
    if (document.querySelector('.modal-overlay') || document.querySelector('.video-wrap.keyboard')) return false
    const target = event.target
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return false
    return true
  }

  function onBridgeDown(event) {
    if (!canBridge(event)) return
    const info = keyInfo(event)
    if (!info) return
    const target = currentButtons().find((item) => item.keyCode === info.keyCode)
    if (!target) return
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat || pressedTouches.has(info.keyCode)) return
    const pointerId = allocatePointerId()
    pressedTouches.set(info.keyCode, { x: target.x, y: target.y, pointerId })
    ctx.sendTouch(target.x, target.y, 'down', pointerId)
  }

  function onBridgeUp(event) {
    if (!bridgeEnabled) return
    const info = keyInfo(event)
    const touch = info ? pressedTouches.get(info.keyCode) : null
    if (!info || !touch) return
    event.preventDefault()
    event.stopPropagation()
    pressedTouches.delete(info.keyCode)
    ctx.sendTouch(touch.x, touch.y, 'up', touch.pointerId)
  }

  function releaseAll() {
    for (const touch of pressedTouches.values()) ctx.sendTouch(touch.x, touch.y, 'up', touch.pointerId)
    pressedTouches.clear()
  }

  function onBlur() {
    releaseAll()
  }

  window.addEventListener('keydown', onBridgeDown, true)
  window.addEventListener('keyup', onBridgeUp, true)
  window.addEventListener('blur', onBlur)

  function onData() {
    if (editing || captureHandler) return
    data = normalize(ctx.getData())
    scheme = activeScheme(data, deviceKey)
    renderPanel()
    renderBalls()
  }
  const dataListener = (event) => {
    if (event.detail && event.detail.id === PLUGIN_ID) onData()
  }
  window.addEventListener('scrcpy-gui:plugin-data', dataListener)

  renderPanel()
  renderBalls()

  return {
    destroy() {
      window.removeEventListener('scrcpy-gui:plugin-data', dataListener)
      window.removeEventListener('keydown', onBridgeDown, true)
      window.removeEventListener('keyup', onBridgeUp, true)
      window.removeEventListener('blur', onBlur)
      releaseAll()
      stopCapture()
      root.remove()
    }
  }
}

function mountSettings(ctx, api) {
  const root = el('div', 'tk-settings')
  ctx.container.appendChild(root)
  let data = normalize(ctx.getData())
  let settingsOrientation = 'portrait'

  function save() {
    return ctx.saveData(data)
  }

  function schemeName(scheme) {
    return scheme.name === 'Default' ? t(ctx, 'defaultScheme') : scheme.name
  }

  function render() {
    root.innerHTML = ''
    const card = el('div', 'tk-card')
    const head = el('div', 'tk-card-title', t(ctx, 'scheme'))
    const add = button('tk-light-btn', '+ ' + t(ctx, 'addScheme'))
    add.addEventListener('click', () => {
      const id = `scheme-${Date.now().toString(36)}`
      data.schemes.push({ id, name: `${t(ctx, 'scheme')} ${data.schemes.length + 1}`, portrait: [], landscape: [], updatedAt: Date.now() })
      data.selectedSchemeId = id
      void save()
      render()
    })
    head.appendChild(add)
    const exportButton = button('tk-light-btn', t(ctx, 'exportScheme'))
    exportButton.addEventListener('click', () => {
      const source = activeScheme(data)
      if (!source) return
      const payload = {
        format: 'scrcpy-gui-tap-keyboard',
        formatVersion: 1,
        pluginVersion: '1.0.0',
        scheme: {
          name: source.name,
          portrait: source.portrait,
          landscape: source.landscape
        }
      }
      const fileName = `${(source.name || 'key-map').replace(/[\\/:*?"<>|]+/g, '_')}.json`
      void ctx.saveTextFile(fileName, JSON.stringify(payload, null, 2)).then((result) => {
        if (result.ok) ctx.notify(t(ctx, 'exportDone'), 'success')
      })
    })
    const importButton = button('tk-light-btn', t(ctx, 'importScheme'))
    importButton.addEventListener('click', () => {
      void ctx.openTextFile().then((result) => {
        if (!result.ok || !result.content) return
        try {
          const payload = JSON.parse(result.content)
          const source = payload && payload.scheme ? payload.scheme : payload
          if (!source || typeof source !== 'object') throw new Error('invalid')
          const portrait = normalizeButtons(source.portrait || source.buttons)
          const landscape = normalizeButtons(source.landscape || source.buttons)
          if (portrait.length === 0 && landscape.length === 0) throw new Error('empty')
          const id = `scheme-${Date.now().toString(36)}`
          const fileName = result.path ? result.path.split(/[\\/]/).pop().replace(/\.json$/i, '') : ''
          const name = `${fileName || source.name || t(ctx, 'importScheme')}`.slice(0, 40)
          data.schemes.push({
            id,
            name,
            portrait: portrait.map((key) => ({ ...key, id: makeId('key') })),
            landscape: landscape.map((key) => ({ ...key, id: makeId('key') })),
            updatedAt: Date.now()
          })
          data.selectedSchemeId = id
          void save()
          render()
          ctx.notify(t(ctx, 'importDone'), 'success')
        } catch {
          ctx.notify(t(ctx, 'invalidFile'), 'error')
        }
      })
    })
    head.append(exportButton, importButton)
    card.appendChild(head)

    const toolbar = el('div', 'tk-scheme-toolbar')
    const select = document.createElement('select')
    select.className = 'tk-select'
    for (const scheme of data.schemes) {
      const option = document.createElement('option')
      option.value = scheme.id
      option.textContent = schemeName(scheme)
      if (scheme.id === data.selectedSchemeId) option.selected = true
      select.appendChild(option)
    }
    select.addEventListener('change', () => {
      data.selectedSchemeId = select.value
      void save()
      render()
    })
    const name = document.createElement('input')
    name.className = 'tk-input'
    name.value = schemeName(activeScheme(data))
    name.addEventListener('blur', () => {
      const value = name.value.trim().slice(0, 40)
      const scheme = activeScheme(data)
      if (!value || !scheme) return
      scheme.name = value
      scheme.updatedAt = Date.now()
      void save()
      render()
    })
    const duplicate = button('tk-light-btn', t(ctx, 'duplicate'))
    duplicate.addEventListener('click', () => {
      const source = activeScheme(data)
      if (!source) return
      const id = `scheme-${Date.now().toString(36)}`
      data.schemes.push({
        id,
        name: `${schemeName(source)} 2`,
        portrait: source.portrait.map((key) => ({ ...key, id: makeId('key') })),
        landscape: source.landscape.map((key) => ({ ...key, id: makeId('key') })),
        updatedAt: Date.now()
      })
      data.selectedSchemeId = id
      void save()
      render()
    })
    const remove = button('tk-light-btn tk-danger', t(ctx, 'delete'))
    remove.disabled = data.schemes.length <= 1
    remove.addEventListener('click', () => {
      if (data.schemes.length <= 1) return
      const id = data.selectedSchemeId
      data.schemes = data.schemes.filter((scheme) => scheme.id !== id)
      for (const [key, value] of Object.entries(data.deviceSchemes)) {
        if (value === id) delete data.deviceSchemes[key]
      }
      data.selectedSchemeId = data.schemes[0].id
      void save()
      render()
    })
    toolbar.append(select, name, duplicate, remove)
    card.appendChild(toolbar)

    const scheme = activeScheme(data)
    const orientationTabs = el('div', 'tk-orientation')
    for (const value of ['portrait', 'landscape']) {
      const tab = button('tk-orientation-tab' + (settingsOrientation === value ? ' active' : ''), t(ctx, value))
      tab.addEventListener('click', () => {
        settingsOrientation = value
        render()
      })
      orientationTabs.appendChild(tab)
    }
    card.appendChild(orientationTabs)

    const activeButtons = scheme ? buttonsFor(scheme, settingsOrientation) : []
    const keyTitle = el('div', 'tk-card-title', t(ctx, 'keys'))
    keyTitle.style.marginTop = '12px'
    card.appendChild(keyTitle)
    if (!scheme || activeButtons.length === 0) {
      card.appendChild(el('div', 'tk-empty', t(ctx, 'noKeys')))
    } else {
      const list = el('div', 'tk-key-list')
      for (const key of activeButtons) {
        const row = el('div', 'tk-key-row')
        row.appendChild(el('span', 'tk-key-badge', key.label))
        const label = document.createElement('input')
        label.className = 'tk-key-label'
        label.value = key.label
        label.addEventListener('blur', () => {
          const value = label.value.trim().slice(0, 12)
          if (value) key.label = value
          void save()
          render()
        })
        row.appendChild(label)
        row.appendChild(el('span', 'tk-key-slider-label', t(ctx, 'sizeShort')))
        const range = document.createElement('input')
        range.type = 'range'
        range.min = '32'
        range.max = '104'
        range.step = '2'
        range.value = String(key.size)
        range.className = 'tk-range'
        range.title = t(ctx, 'sizeShort')
        range.addEventListener('input', () => {
          key.size = clamp(Number(range.value), 32, 104)
          void save()
        })
        row.appendChild(range)
        row.appendChild(el('span', 'tk-key-slider-label', t(ctx, 'opacity')))
        const opacity = document.createElement('input')
        opacity.type = 'range'
        opacity.min = '20'
        opacity.max = '100'
        opacity.step = '1'
        opacity.value = String(Math.round(key.opacity * 100))
        opacity.className = 'tk-range'
        opacity.title = t(ctx, 'opacity')
        opacity.addEventListener('input', () => {
          key.opacity = clamp(Number(opacity.value) / 100, 0.2, 1)
          void save()
        })
        row.appendChild(opacity)
        row.appendChild(el('span', 'tk-key-pos', `${Math.round(key.x * 100)}% · ${Math.round(key.y * 100)}%`))
        const del = button('tk-light-btn tk-danger', t(ctx, 'delete'))
        del.addEventListener('click', () => {
          scheme[settingsOrientation] = buttonsFor(scheme, settingsOrientation).filter((item) => item.id !== key.id)
          void save()
          render()
        })
        row.appendChild(del)
        list.appendChild(row)
      }
      card.appendChild(list)
    }
    card.appendChild(el('div', 'tk-tip', t(ctx, 'settingsHint')))
    root.appendChild(card)

    const devicesCard = el('div', 'tk-card')
    devicesCard.appendChild(el('div', 'tk-card-title', t(ctx, 'devices')))
    const known = Object.entries(data.knownDevices).sort((a, b) => b[1].lastSeen - a[1].lastSeen)
    if (known.length === 0) {
      devicesCard.appendChild(el('div', 'tk-empty', t(ctx, 'noDevices')))
    } else {
      const list = el('div', 'tk-device-list')
      for (const [key, device] of known) {
        const row = el('div', 'tk-device-row')
        const copy = el('div', 'tk-device-copy')
        copy.appendChild(el('strong', '', device.name))
        copy.appendChild(el('span', '', `${new Date(device.lastSeen).toLocaleString()} · ${key.slice(0, 12)}`))
        row.appendChild(copy)
        const deviceSelect = document.createElement('select')
        deviceSelect.className = 'tk-select'
        for (const item of data.schemes) {
          const option = document.createElement('option')
          option.value = item.id
          option.textContent = schemeName(item)
          if (item.id === (data.deviceSchemes[key] || data.selectedSchemeId)) option.selected = true
          deviceSelect.appendChild(option)
        }
        deviceSelect.addEventListener('change', () => {
          data.deviceSchemes[key] = deviceSelect.value
          void save()
        })
        row.appendChild(deviceSelect)
        const forget = button('tk-light-btn', t(ctx, 'forget'))
        forget.addEventListener('click', () => {
          delete data.knownDevices[key]
          delete data.deviceSchemes[key]
          void save()
          render()
        })
        row.appendChild(forget)
        list.appendChild(row)
      }
      devicesCard.appendChild(list)
    }
    root.appendChild(devicesCard)
  }

  const onData = (event) => {
    if (!event.detail || event.detail.id !== PLUGIN_ID) return
    const active = document.activeElement
    if (active && root.contains(active)) return
    data = normalize(ctx.getData())
    render()
  }
  window.addEventListener('scrcpy-gui:plugin-data', onData)
  render()

  return {
    destroy() {
      window.removeEventListener('scrcpy-gui:plugin-data', onData)
      root.remove()
    }
  }
}

module.exports = {
  activate(api) {
    api.addStyle(PLUGIN_CSS)
    api.registerDeviceOverlay((ctx) => mountOverlay(ctx, api))
    api.registerSettings((ctx) => mountSettings(ctx, api))
  }
}
