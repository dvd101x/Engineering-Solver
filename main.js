import './style.css'

import initialState from './ext/initialState.js'

import { EditorState } from '@codemirror/state'
import { EditorView, basicSetup } from 'codemirror'
import { mathjs } from './mathjs.js'

import Plotly from 'plotly.js-dist-min'

import katex from 'katex'
import 'katex/dist/katex.min.css'

import texmath from 'markdown-it-texmath'
import markdownit from 'markdown-it'
import 'markdown-it-texmath/css/texmath.css'

import 'github-markdown-css/github-markdown.css'

import { insertExampleFunc } from './examples.js'

import Alpine from 'alpinejs'
import { createStorageV2 } from './ext/storageV2.js'

import { clearFragment, loadFromFragment, createFragmentLink, onFragmentChange } from './fragmentLoader.js'

window.Alpine = Alpine
Alpine.start()

const md = markdownit({ html: true }).use(texmath, {
  engine: katex,
  delimiters: ['dollars', 'beg_end'],
  katexOptions: { macros: { '\\RR': '\\mathbb{R}' } }
})

const wait = 300
const waitToSave = 1000

const tabsField = document.getElementById('tabs')
const tabAddButton = document.getElementById('tabAddButton')
const insertButton = document.getElementById('exampleInsert')
const exampleSelect = document.getElementById('exampleSelector')
const exampleInsertMode = document.getElementById('exampleInsertMode')
const outputs = document.getElementById('OUTPUT')
const executionStatus = document.getElementById('executionStatus')
const runNowButton = document.getElementById('runNowButton')
const shareLinkButton = document.getElementById('shareLink')
const plotFigures = new WeakMap()

const documentsSelect = document.getElementById('documentsSelect')
const docOpenButton = document.getElementById('docOpen')
const docNewButton = document.getElementById('docNew')
const docRenameButton = document.getElementById('docRename')
const docDeleteButton = document.getElementById('docDelete')
const docDownloadButton = document.getElementById('docDownload')

const numberOfSessions = 20
const listOfSessions = Array.from({ length: numberOfSessions }, (_, i) => i + 1)

const LEGACY_LAST_TAB_KEY = 'lastTab'
const LEGACY_SESSION_PREFIX = 'localSession'

let workerState = initialState
let parserState = {}

const mathWorker = new Worker(new URL('./mathWorker.js', import.meta.url), { type: 'module' })

const storageController = createStorageV2({
  maxSlots: numberOfSessions,
  listOfSessions,
  legacyLastTabKey: LEGACY_LAST_TAB_KEY,
  legacySessionPrefix: LEGACY_SESSION_PREFIX
})
const storageState = storageController.state
storageController.ensureAtLeastOneOpenTab(insertExampleFunc('newtonSecondLaw'))

let lastTab = storageState.index.activeSlot
let sessions = []
let sessionNames = []

for (let ID of listOfSessions) {
  sessions[ID] = null
  sessionNames[ID] = null
}

renderTabs()
refreshDocumentsMenu()

let timer
let timerSave
let autoRun = localStorage.getItem('solver:autoRun') !== '0'
let currentRequestId = 0

outputs.classList.toggle('show-expressions', localStorage.getItem('solver:showExpressions') === '1')

function setExecutionStatus(message, state = 'ready') {
  executionStatus.textContent = message
  executionStatus.dataset.state = state
}

document.addEventListener('solver-ui-show-expressions-changed', (event) => {
  outputs.classList.toggle('show-expressions', event.detail.value)
})

document.addEventListener('solver-ui-theme-changed', (event) => {
  outputs.querySelectorAll('.js-plotly-plot').forEach((plot) => {
    const figure = plotFigures.get(plot)
    if (figure) {
      Plotly.react(
        plot,
        figure.data,
        createPlotThemeLayout(figure.layout, event.detail.resolved),
        figure.config
      )
    }
  })
})

const codeFromUrl = loadFromFragment()
if (codeFromUrl) {
  const targetSlot = findAvailableSlot() || lastTab
  setSessionText(targetSlot, codeFromUrl)
  setActiveSlot(targetSlot)
  lastTab = targetSlot
  clearFragment()
}

sessions[lastTab] = createState(lastTab)

let editor = new EditorView({
  state: sessions[lastTab],
  parent: document.querySelector('#INPUT')
})

document.addEventListener('solver-ui-autorun-changed', (event) => {
  autoRun = event.detail.value
  clearTimeout(timer)

  if (autoRun) {
    const text = editor.state.doc.toString()
    if (text.trim()) {
      setExecutionStatus('Waiting to calculate…', 'pending')
      timer = setTimeout(sendWorkToMathWorker, wait, text)
    } else {
      sendWorkToMathWorker(text)
    }
  } else {
    currentRequestId++
    setExecutionStatus(editor.state.doc.toString().trim() ? 'Auto-run off' : 'Ready', 'ready')
  }
})

runNowButton.addEventListener('click', () => {
  sendWorkToMathWorker(editor.state.doc.toString())
})

tabsField.addEventListener('click', (event) => {
  const closeButton = event.target.closest('.tab-close')
  if (closeButton) {
    event.preventDefault()
    closeTab(Number.parseInt(closeButton.dataset.slot, 10))
    return
  }

  const tabButton = event.target.closest('.tab-select')
  if (tabButton) {
    activateTab(Number.parseInt(tabButton.dataset.slot, 10))
  }
})

tabAddButton.addEventListener('click', createNewNotebook)

docOpenButton.addEventListener('click', () => {
  const docId = documentsSelect.value
  if (!docId) {
    return
  }

  openDocumentInSlot(docId, Number.parseInt(lastTab, 10))
})

docNewButton.addEventListener('click', createNewNotebook)

docRenameButton.addEventListener('click', () => {
  const docId = documentsSelect.value
  const doc = storageState.docsById[docId]
  if (!doc) {
    return
  }

  const candidate = window.prompt('Document name', doc.name || '')
  if (candidate === null) {
    return
  }

  renameDocument(docId, candidate)
})

docDeleteButton.addEventListener('click', () => {
  const docId = documentsSelect.value
  const doc = storageState.docsById[docId]
  if (!doc) {
    return
  }

  if (!window.confirm(`Delete document "${doc.name}"?`)) {
    return
  }

  deleteDocument(docId)
})

docDownloadButton.addEventListener('click', () => {
  const docId = storageState.index.slotDocIds[Number.parseInt(lastTab, 10) - 1]
  const activeDocumentName = storageState.docsById[docId]?.name || 'Notebook'
  const filename = `${activeDocumentName.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Notebook'}.txt`
  const blob = new Blob([editor.state.doc.toString()], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const downloadLink = document.createElement('a')
  downloadLink.href = url
  downloadLink.download = filename
  downloadLink.style.position = 'fixed'
  downloadLink.style.left = '-10000px'
  downloadLink.style.top = '0'
  document.body.appendChild(downloadLink)
  downloadLink.click()
  downloadLink.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
})

shareLinkButton.addEventListener('click', () => {
  const code = editor.state.doc.toString()
  const shareableLink = createFragmentLink(code)
  navigator.clipboard.writeText(shareableLink).then(() => {
    alert('Shareable link copied to clipboard!')
  }, (err) => {
    alert('Failed to copy link: ' + err)
  })
})

insertButton.addEventListener('click', () => {
  const exampleToInsert = insertExampleFunc(exampleSelect.value)
  const mode = exampleInsertMode.value

  if (mode === 'new') {
    sessions[lastTab] = editor.state
    saveSession(lastTab)
    const slot = findAvailableSlot() || Number.parseInt(lastTab, 10)
    const docId = createDocument(generateDefaultDocumentName(), exampleToInsert)
    if (!docId) {
      return
    }

    openDocumentInSlot(docId, slot)
    if (storageState.index.slotDocIds[lastTab - 1] !== docId) {
      return
    }
    return
  }

  const currentText = editor.state.doc.toString()
  if (mode === 'replace' && currentText.trim() && !window.confirm('Replace the current notebook contents with this example?')) {
    return
  }

  const replace = mode === 'replace'
  const insertion = mode === 'append' && currentText && !currentText.endsWith('\n')
    ? `\n${exampleToInsert}`
    : exampleToInsert
  const from = replace ? 0 : editor.state.doc.length
  editor.dispatch({
    changes: {
      from,
      to: replace ? editor.state.doc.length : from,
      insert: insertion
    }
  })
  editor.focus()
})

mathWorker.onmessage = function (oEvent) {
  const results = JSON.parse(oEvent.data)
  if (results.error) {
    outputs.textContent = results.error
    setExecutionStatus('Calculation failed', 'error')
    return
  }

  if (results.requestId !== undefined && results.requestId !== currentRequestId) {
    return
  }
  if (results.requestId === undefined && currentRequestId > 0) {
    return
  }

  const tabToSave = lastTab
  outputs.innerHTML = ''

  results.outputs.forEach(out => {
    switch (out.type) {
      case 'math':
        out.text.forEach(e => {
          const pre = document.createElement('pre')
          pre.className = 'output-block'
          pre.setAttribute('data-from-line', e.from)
          pre.setAttribute('data-to-line', e.to)
          if (e.visible) {
            const source = document.createElement('code')
            source.className = 'output-source'
            source.textContent = e.source
            pre.appendChild(source)

            const type = e.type
            const value = e.result
            let div
            switch (type) {
              case 'string':
                div = document.createElement('code')
                div.innerHTML = value
                pre.appendChild(div)
                break
              case 'any':
                div = document.createElement('div')
                div.textContent = value
                pre.appendChild(div)
                break
              case 'error':
                div = document.createElement('div')
                div.className = 'output-error'
                div.innerHTML = value
                pre.appendChild(div)
                break
              case 'plot':
                div = document.createElement('div')
                try {
                  const figure = {
                    data: e.result.data,
                    layout: e.result.layout,
                    config: e.result.config
                  }
                  plotFigures.set(div, figure)
                  Plotly.newPlot(
                    div,
                    figure.data,
                    createPlotThemeLayout(figure.layout, document.body.dataset.theme),
                    figure.config
                  )
                } catch (error) {
                  div.innerHTML = 'myError:' + error.toString()
                }
                pre.appendChild(div)
                break
            }
          } else {
            pre.style.display = 'none'
          }
          outputs.appendChild(pre)
        })
        break
      case 'markdown': {
        const div = document.createElement('div')
        div.className = 'block-header output-markdown'
        div.setAttribute('data-from-line', out.from)
        div.setAttribute('data-to-line', out.to)
        div.innerHTML = md.render(out.text)
        outputs.appendChild(div)
        break
      }
    }
  })

  updateSelection()
  setExecutionStatus(results.requestId === undefined ? 'Ready' : 'Results updated', 'ready')
  clearTimeout(timerSave)
  sessions[lastTab] = editor.state
  timerSave = setTimeout(saveSession, waitToSave, tabToSave)

  if (results.mathState) {
    workerState = results.mathState
  }
  if (results.parserState) {
    parserState = results.parserState
  }
}

function createState(ID) {
  return EditorState.create({
    doc: getSessionText(ID),
    extensions: [
      basicSetup,
      mathjs(() => workerState, () => parserState),
      EditorView.lineWrapping,
      EditorView.updateListener.of(update => {
        if (update.docChanged) {
          const text = update.state.doc.toString()
          clearTimeout(timer)
          currentRequestId++
          outputs.innerHTML = ''

          if (!text.trim()) {
            setExecutionStatus('Ready', 'ready')
          } else if (autoRun) {
            setExecutionStatus('Waiting to calculate…', 'pending')
            timer = setTimeout(sendWorkToMathWorker, wait, text)
          } else {
            setExecutionStatus('Changes not run', 'pending')
          }
        } else if (update.selectionSet) {
          updateSelection()
        }
      })
    ]
  })
}

function updateSelection() {
  const selectedFrom = editor.state.doc.lineAt(
    editor.state.selection.ranges[editor.state.selection.mainIndex].from
  ).number - 1

  const selectedTo = editor.state.doc.lineAt(
    editor.state.selection.ranges[editor.state.selection.mainIndex].to
  ).number - 1

  let firstSelectedOutput
  Array.from(outputs.children).forEach(outputNode => {
    const fromLine = Number.parseInt(outputNode.getAttribute('data-from-line'), 10)
    const toLine = Number.parseInt(outputNode.getAttribute('data-to-line'), 10)
    const selected = Number.isFinite(fromLine) &&
      Number.isFinite(toLine) &&
      fromLine <= selectedTo &&
      toLine >= selectedFrom

    outputNode.classList.toggle('output-selected', selected)
    if (selected && !firstSelectedOutput) {
      firstSelectedOutput = outputNode
    }
  })

  firstSelectedOutput?.scrollIntoView({ block: 'nearest', inline: 'start' })
}

function renderTabs() {
  tabsField.innerHTML = ''
  const openSlots = getOpenSlots()

  if (openSlots.length === 0) {
    return
  }

  if (!openSlots.includes(Number.parseInt(lastTab, 10))) {
    lastTab = openSlots[0]
    setActiveSlot(lastTab)
  }

  openSlots.forEach((ID) => {
    const wrapper = document.createElement('div')
    wrapper.className = 'tab-item'

    const isActive = Number.parseInt(lastTab, 10) === ID
    if (isActive) {
      wrapper.classList.add('is-active')
    }

    const tabButton = document.createElement('button')
    tabButton.type = 'button'
    tabButton.className = 'tab-select'
    tabButton.id = 'tab' + ID
    tabButton.dataset.slot = String(ID)
    tabButton.setAttribute('aria-pressed', String(isActive))
    wrapper.appendChild(tabButton)

    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.className = 'tab-close'
    closeBtn.id = 'closeTab' + ID
    closeBtn.dataset.slot = String(ID)
    closeBtn.setAttribute('aria-label', 'Close notebook tab')
    closeBtn.textContent = 'x'
    wrapper.appendChild(closeBtn)

    tabsField.appendChild(wrapper)
    sessionNames[ID] = setSessionName(ID)
  })
}

function activateTab(ID) {
  if (!getOpenSlots().includes(ID) || ID === Number.parseInt(lastTab, 10)) {
    return
  }

  if (sessions[ID] === null) {
    sessions[ID] = createState(ID)
  }

  sessions[lastTab] = editor.state
  saveSession(lastTab)

  editor.setState(sessions[ID])
  editor.focus()

  setActiveSlot(ID)
  lastTab = ID
  prepareActiveDocument()
  renderTabs()
  refreshDocumentsMenu()
}

function createNewNotebook() {
  const slot = findAvailableSlot() || Number.parseInt(lastTab, 10)
  const docId = createDocument(generateDefaultDocumentName(), insertExampleFunc('newtonSecondLaw'))
  if (docId) {
    openDocumentInSlot(docId, slot)
  }
}

function getOpenSlots() {
  return storageController.getOpenSlots()
}

function closeTab(slot) {
  if (!beginStorageWrite()) {
    return
  }

  const slotDocId = storageState.index.slotDocIds[slot - 1]
  if (!slotDocId) {
    return
  }

  storageState.index.slotDocIds[slot - 1] = null
  sessions[slot] = null
  sessionNames[slot] = null
  syncOpenTabsFromSlots()

  let openSlots = getOpenSlots()
  if (openSlots.length === 0) {
    const fallback = Math.max(1, Math.min(numberOfSessions, storageState.index.activeSlot || 1))
    const newDocId = createDocument(generateDefaultDocumentName(), '')
    if (newDocId) {
      storageState.index.slotDocIds[fallback - 1] = newDocId
      syncOpenTabsFromSlots()
      openSlots = getOpenSlots()
    }
  }

  if (openSlots.length > 0 && Number.parseInt(lastTab, 10) === slot) {
    const nextSlot = openSlots[0]
    lastTab = nextSlot
    storageState.index.activeSlot = nextSlot
    storageState.index.activeTabId = storageState.index.slotDocIds[nextSlot - 1]
    if (!sessions[nextSlot]) {
      sessions[nextSlot] = createState(nextSlot)
    }
    editor.setState(sessions[nextSlot])
    editor.focus()
    prepareActiveDocument()
  }

  persistStorageIndex()
  renderTabs()
  refreshDocumentsMenu()
}

function getSessionText(ID) {
  return storageController.getSessionText(ID)
}

function setSessionName(ID) {
  const docId = storageState.index.slotDocIds[ID - 1]
  const doc = docId ? storageState.docsById[docId] : null
  const tabButton = document.getElementById('tab' + ID)
  if (!tabButton) {
    return doc?.name || null
  }

  if (doc) {
    const noteBookName = doc.name || `Notebook ${ID}`
    tabButton.textContent = noteBookName
    tabButton.title = noteBookName
    const closeButton = document.getElementById('closeTab' + ID)
    closeButton?.setAttribute('aria-label', `Close ${noteBookName} tab; document remains saved`)
    if (closeButton) {
      closeButton.title = `Close ${noteBookName} tab; document remains saved`
    }
    return noteBookName
  }

  tabButton.textContent = 'Empty'
  tabButton.title = 'Empty'
  return null
}

function saveSession(sessionID) {
  const thisSession = sessions[sessionID]
  if (thisSession !== null) {
    const textToSave = thisSession.doc.toString().replace(/\r\n/g, '\n')
    setSessionText(sessionID, textToSave)
    sessionNames[sessionID] = setSessionName(sessionID)
  }
}

function setSessionText(ID, text) {
  if (!beginStorageWrite()) {
    return false
  }

  const normalizedText = String(text ?? '').replace(/\r\n/g, '\n')
  let docId = storageState.index.slotDocIds[ID - 1]

  if (normalizedText.trim() === '') {
    if (docId) {
      localStorage.removeItem(getDocStorageKey(docId))
      delete storageState.docsById[docId]
      storageState.index.slotDocIds[ID - 1] = null
      syncOpenTabsFromSlots()
    }
  } else {
    if (!docId) {
      docId = `doc-${ID}-${Date.now()}`
      storageState.index.slotDocIds[ID - 1] = docId
    }

    const previous = storageState.docsById[docId]
    const nextDoc = {
      id: docId,
      name: previous?.name || generateDefaultDocumentName(),
      content: normalizedText,
      createdAt: previous?.createdAt || Date.now(),
      updatedAt: Date.now()
    }

    storageState.docsById[docId] = nextDoc
    localStorage.setItem(getDocStorageKey(docId), JSON.stringify(nextDoc))
    syncOpenTabsFromSlots()
  }

  storageState.index.activeTabId = storageState.index.slotDocIds[storageState.index.activeSlot - 1] || null
  persistStorageIndex()
  renderTabs()
  refreshDocumentsMenu()
  return true
}

function setActiveSlot(ID) {
  if (!beginStorageWrite()) {
    return
  }

  const numericID = Number.parseInt(ID, 10)
  const clamped = Number.isFinite(numericID)
    ? Math.max(1, Math.min(numberOfSessions, numericID))
    : 1

  storageState.index.activeSlot = clamped
  storageState.index.activeTabId = storageState.index.slotDocIds[clamped - 1] || null
  persistStorageIndex()

  localStorage.setItem(LEGACY_LAST_TAB_KEY, String(clamped))
  refreshDocumentsMenu()
}

function sendWorkToMathWorker(mathExpressions) {
  if (mathExpressions.trim() !== '') {
    const expressions = mathExpressions.replace(/\r?\n/g, '\n')
    const request = { expr: expressions, requestId: ++currentRequestId }
    setExecutionStatus('Calculating…', 'running')
    mathWorker.postMessage(JSON.stringify(request))
  } else {
    currentRequestId++
    outputs.innerHTML = ''
    setExecutionStatus('Ready', 'ready')
  }
}

function createPlotThemeLayout(layout = {}, theme) {
  if (theme !== 'dark') {
    return layout
  }

  const axisTheme = {
    color: '#a0b1c1',
    gridcolor: '#3d4a57',
    zerolinecolor: '#566676',
    linecolor: '#566676'
  }
  const scene = layout.scene || {}

  return {
    ...layout,
    paper_bgcolor: layout.paper_bgcolor ?? 'rgba(0, 0, 0, 0)',
    plot_bgcolor: layout.plot_bgcolor ?? 'rgba(0, 0, 0, 0)',
    font: { color: '#e3e9ef', ...layout.font },
    xaxis: { ...axisTheme, ...layout.xaxis },
    yaxis: { ...axisTheme, ...layout.yaxis },
    scene: {
      ...scene,
      bgcolor: scene.bgcolor ?? 'rgba(0, 0, 0, 0)',
      xaxis: { ...axisTheme, ...scene.xaxis },
      yaxis: { ...axisTheme, ...scene.yaxis },
      zaxis: { ...axisTheme, ...scene.zaxis }
    }
  }
}

function prepareActiveDocument() {
  clearTimeout(timer)
  currentRequestId++
  outputs.innerHTML = ''

  const text = editor.state.doc.toString()
  if (!text.trim()) {
    setExecutionStatus('Ready', 'ready')
  } else if (autoRun) {
    setExecutionStatus('Waiting to calculate…', 'pending')
    timer = setTimeout(sendWorkToMathWorker, wait, text)
  } else {
    setExecutionStatus('Changes not run', 'pending')
  }
}

onFragmentChange((code) => {
  const targetSlot = findAvailableSlot() || lastTab
  setSessionText(targetSlot, code)
  setActiveSlot(targetSlot)
  lastTab = targetSlot
  sessions[targetSlot] = createState(targetSlot)
  editor.setState(sessions[targetSlot])
  prepareActiveDocument()
  renderTabs()
  clearFragment()
})

function findAvailableSlot() {
  return listOfSessions.find(ID => !storageState.index.slotDocIds[ID - 1]) || null
}

function refreshDocumentsMenu() {
  if (!documentsSelect) {
    return
  }

  const sortedDocs = Object.values(storageState.docsById)
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))

  const selected = documentsSelect.value
  documentsSelect.innerHTML = ''

  sortedDocs.forEach((doc) => {
    const option = document.createElement('option')
    option.value = doc.id
    option.textContent = doc.name || doc.id
    documentsSelect.appendChild(option)
  })

  const activeDocId = storageState.index.slotDocIds[Number.parseInt(lastTab, 10) - 1]
  if (activeDocId && storageState.docsById[activeDocId]) {
    documentsSelect.value = activeDocId
  } else if (selected && storageState.docsById[selected]) {
    documentsSelect.value = selected
  }
}

function openDocumentInSlot(docId, slot) {
  if (!storageState.docsById[docId]) {
    return
  }

  if (!beginStorageWrite()) {
    return
  }

  const existingSlot = listOfSessions.find(ID => storageState.index.slotDocIds[ID - 1] === docId)
  const targetSlot = existingSlot || Math.max(1, Math.min(numberOfSessions, slot))

  storageState.index.slotDocIds[targetSlot - 1] = docId
  syncOpenTabsFromSlots()

  persistStorageIndex()
  sessionNames[targetSlot] = setSessionName(targetSlot)
  sessions[targetSlot] = createState(targetSlot)
  lastTab = targetSlot
  editor.setState(sessions[targetSlot])
  editor.focus()
  prepareActiveDocument()
  renderTabs()
  refreshDocumentsMenu()
}

function createDocument(name, content) {
  if (!beginStorageWrite()) {
    return null
  }

  const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const uniqueName = generateUniqueDocumentName(name)
  const now = Date.now()
  const doc = {
    id: docId,
    name: uniqueName,
    content: content || '',
    createdAt: now,
    updatedAt: now
  }

  storageState.docsById[docId] = doc
  localStorage.setItem(getDocStorageKey(docId), JSON.stringify(doc))
  storageState.index.openTabs.push(docId)
  persistStorageIndex()
  refreshDocumentsMenu()
  return docId
}

function renameDocument(docId, requestedName) {
  const doc = storageState.docsById[docId]
  if (!doc) {
    return
  }

  if (!beginStorageWrite()) {
    return
  }

  const baseName = String(requestedName || '').trim() || generateDefaultDocumentName()
  const uniqueName = generateUniqueDocumentName(baseName, docId)
  doc.name = uniqueName
  doc.updatedAt = Date.now()
  localStorage.setItem(getDocStorageKey(docId), JSON.stringify(doc))
  persistStorageIndex()

  listOfSessions.forEach((slot) => {
    if (storageState.index.slotDocIds[slot - 1] === docId) {
      sessionNames[slot] = setSessionName(slot)
    }
  })

  renderTabs()
  refreshDocumentsMenu()
}

function deleteDocument(docId) {
  if (!storageState.docsById[docId]) {
    return
  }

  if (!beginStorageWrite()) {
    return
  }

  localStorage.removeItem(getDocStorageKey(docId))
  delete storageState.docsById[docId]

  storageState.index.slotDocIds = storageState.index.slotDocIds.map(id => id === docId ? null : id)
  syncOpenTabsFromSlots()

  listOfSessions.forEach((slot) => {
    sessionNames[slot] = setSessionName(slot)
    if (storageState.index.slotDocIds[slot - 1] === null) {
      sessions[slot] = null
    }
  })

  const nextOpen = getOpenSlots()[0]
  if (nextOpen) {
    storageState.index.activeSlot = nextOpen
    storageState.index.activeTabId = storageState.index.slotDocIds[nextOpen - 1]
    lastTab = nextOpen
    if (!sessions[nextOpen]) {
      sessions[nextOpen] = createState(nextOpen)
    }
    editor.setState(sessions[nextOpen])
    editor.focus()
  } else {
    ensureAtLeastOneOpenTab()
    lastTab = storageState.index.activeSlot
    sessions[lastTab] = createState(lastTab)
    editor.setState(sessions[lastTab])
  }

  prepareActiveDocument()
  persistStorageIndex()
  renderTabs()
  refreshDocumentsMenu()
}

function generateDefaultDocumentName() {
  return storageController.generateDefaultDocumentName()
}

function generateUniqueDocumentName(baseName, ignoreDocId = null) {
  return storageController.generateUniqueDocumentName(baseName, ignoreDocId)
}

function beginStorageWrite() {
  return storageController.beginStorageWrite()
}

function persistStorageIndex() {
  storageController.persistStorageIndex()
}

function getDocStorageKey(docId) {
  return storageController.getDocStorageKey(docId)
}

function syncOpenTabsFromSlots() {
  storageController.syncOpenTabsFromSlots()
}
