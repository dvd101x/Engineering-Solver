import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.join(__dirname, '..')

test('main.js exports required global variables and functions', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  assert.match(mainContent, /mathWorker/, 'mathWorker should be defined in main.js')
  assert.match(mainContent, /new Worker/, 'Worker should be instantiated in main.js')
  assert.match(mainContent, /sendWorkToMathWorker/, 'sendWorkToMathWorker function should be defined')
  assert.match(mainContent, /mathWorker\.onmessage|mathWorker\.postMessage/, 'mathWorker message handlers should be defined')
})

test('main.js initializes Worker with correct parameters', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  assert.match(mainContent, /new Worker\(new URL\(['"]\.\/mathWorker\.js['"],\s*import\.meta\.url\)/, 'Worker should use correct URL')
  assert.match(mainContent, /type:\s*['"]module['"]/, 'Worker should be initialized as module type')
})

test('mathWorker.js contains message handler', () => {
  const workerContent = fs.readFileSync(path.join(projectRoot, 'mathWorker.js'), 'utf-8')

  assert.match(workerContent, /self\.onmessage/, 'mathWorker.js should have onmessage handler')
})

test('all Worker-dependent functions are defined after Worker initialization', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  const mathWorkerMatch = mainContent.match(/const mathWorker = new Worker/)
  const onmessageMatch = mainContent.match(/mathWorker\.onmessage/)
  const sendWorkMatch = mainContent.match(/function sendWorkToMathWorker/)

  assert.ok(mathWorkerMatch, 'mathWorker initialization should exist')
  assert.ok(onmessageMatch, 'mathWorker.onmessage handler should exist')
  assert.ok(sendWorkMatch, 'sendWorkToMathWorker function should exist')

  const workerIndex = mainContent.indexOf('const mathWorker = new Worker')
  const onmessageIndex = mainContent.indexOf('mathWorker.onmessage')
  const sendWorkIndex = mainContent.indexOf('function sendWorkToMathWorker')

  assert.ok(
    workerIndex < onmessageIndex,
    'mathWorker should be initialized before onmessage handler is set'
  )
  assert.ok(
    workerIndex < sendWorkIndex,
    'mathWorker should be initialized before sendWorkToMathWorker is defined'
  )
})

test('sendWorkToMathWorker references mathWorker correctly', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  const sendWorkFunctionMatch = mainContent.match(
    /function sendWorkToMathWorker\(mathExpressions\)\s*{[\s\S]*?mathWorker\.postMessage/
  )

  assert.ok(sendWorkFunctionMatch, 'sendWorkToMathWorker should call mathWorker.postMessage')
})

test('mathWorker.onmessage handler is defined in main.js', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  assert.match(mainContent, /mathWorker\.onmessage\s*=\s*function/, 'mathWorker.onmessage should be assigned')
})

test('Worker initialization uses Vite-compatible URL handling', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  assert.match(mainContent, /import\.meta\.url/, 'Should use import.meta.url for Vite compatibility')
  assert.match(mainContent, /new URL\(/, 'Should use URL constructor for path resolution')
})

test('all required DOM elements are queried before use', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  const requiredElements = [
    'tabs',
    'exampleInsert',
    'exampleSelector',
    'OUTPUT',
    'shareLink',
    'documentsSelect',
    'docOpen',
    'docNew',
    'docRename',
    'docDelete'
  ]

  for (const elemId of requiredElements) {
    assert.match(
      mainContent,
      new RegExp(`document\\.getElementById\\(['"]${elemId}['"]\\)`),
      `Element with ID "${elemId}" should be queried`
    )
  }
})

test('editor is initialized with correct parent element', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  const editorMatch = mainContent.match(/let editor = new EditorView/)
  const inputMatch = mainContent.match(/document\.querySelector\(['"]#INPUT['"]\)/)

  assert.ok(editorMatch, 'editor should be initialized')
  assert.ok(inputMatch, 'INPUT element should be queried for editor parent')

  // Check that the editor initialization includes the INPUT element as parent
  const editorInitPattern = /let editor = new EditorView\(\{[\s\S]*?parent:\s*document\.querySelector\(['"]#INPUT['"]\)/
  assert.match(mainContent, editorInitPattern, 'INPUT element should be used as editor parent')
})

test('storageController is initialized before being used', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  const storageControllerInit = mainContent.match(/const storageController = createStorageV2/)
  const storageControllerUse = mainContent.match(/const storageState = storageController\.state/)

  assert.ok(storageControllerInit, 'storageController should be initialized')
  assert.ok(storageControllerUse, 'storageController should be used to get storageState')

  const initIndex = mainContent.indexOf('const storageController = createStorageV2')
  const useIndex = mainContent.indexOf('const storageState = storageController.state')

  assert.ok(
    initIndex < useIndex,
    'storageController should be initialized before storageState is extracted'
  )
})

test('no undefined global references in event listeners', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  // Check that event listeners only reference defined variables
  const eventListenerPattern = /addEventListener\(['"]([^'"]+)['"]\s*,\s*\([^)]*\)\s*=>\s*{[\s\S]*?}/g
  const matches = mainContent.match(eventListenerPattern)

  assert.ok(matches && matches.length > 0, 'Event listeners should be defined')

  // Verify common variables used in listeners are initialized
  const usedVariables = ['tabsField', 'docOpenButton', 'docNewButton', 'docRenameButton', 'docDeleteButton', 'shareLinkButton', 'insertButton']
  for (const variable of usedVariables) {
    const initialized = mainContent.match(new RegExp(`const ${variable}\\s*=\\s*document\\.getElementById`))
    assert.ok(initialized, `${variable} should be initialized before event listeners`)
  }
})

test('all imported modules are used to prevent unused dependencies', () => {
  const mainContent = fs.readFileSync(path.join(projectRoot, 'main.js'), 'utf-8')

  const imports = [
    'initialState',
    'EditorState',
    'EditorView',
    'basicSetup',
    'mathjs',
    'Plotly',
    'katex',
    'texmath',
    'markdownit',
    'insertExampleFunc',
    'Alpine',
    'createStorageV2',
    'clearFragment',
    'loadFromFragment',
    'createFragmentLink',
    'onFragmentChange'
  ]

  for (const importName of imports) {
    assert.match(
      mainContent,
      new RegExp(`\\b${importName}\\b`),
      `Imported module "${importName}" should be used somewhere in main.js`
    )
  }
})
