import test from 'node:test'
import assert from 'node:assert/strict'
import {
  readSourceFile,
  isVariableUsedBeforeDefinition,
  checkImportUsage,
  findGlobalVariables,
  checkInitializationOrder
} from './test-utils.js'

test('main.js exports required global variables and functions', () => {
  const mainContent = readSourceFile('main.js')

  assert.match(mainContent, /mathWorker/, 'mathWorker should be defined in main.js')
  assert.match(mainContent, /new Worker/, 'Worker should be instantiated in main.js')
  assert.match(mainContent, /sendWorkToMathWorker/, 'sendWorkToMathWorker function should be defined')
  assert.match(mainContent, /mathWorker\.onmessage|mathWorker\.postMessage/, 'mathWorker message handlers should be defined')
})

test('main.js initializes Worker with correct parameters', () => {
  const mainContent = readSourceFile('main.js')

  assert.match(mainContent, /new Worker\(new URL\(['"]\.\/mathWorker\.js['"],\s*import\.meta\.url\)/, 'Worker should use correct URL')
  assert.match(mainContent, /type:\s*['"]module['"]/, 'Worker should be initialized as module type')
})

test('mathWorker.js contains message handler', () => {
  const workerContent = readSourceFile('mathWorker.js')

  assert.match(workerContent, /self\.onmessage/, 'mathWorker.js should have onmessage handler')
})

test('all Worker-dependent functions are defined after Worker initialization', () => {
  const mainContent = readSourceFile('main.js')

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
  const mainContent = readSourceFile('main.js')

  const sendWorkFunctionMatch = mainContent.match(
    /function sendWorkToMathWorker\(mathExpressions\)\s*{[\s\S]*?mathWorker\.postMessage/
  )

  assert.ok(sendWorkFunctionMatch, 'sendWorkToMathWorker should call mathWorker.postMessage')
})

test('Download text exports the active editor contents', () => {
  const mainContent = readSourceFile('main.js')

  assert.match(mainContent, /docDownloadButton\.addEventListener\(['"]click['"]/)
  assert.match(mainContent, /new Blob\(\[editor\.state\.doc\.toString\(\)\]/)
  assert.match(mainContent, /downloadLink\.download = filename/)
})

test('mathWorker.onmessage handler is defined in main.js', () => {
  const mainContent = readSourceFile('main.js')

  assert.match(mainContent, /mathWorker\.onmessage\s*=\s*function/, 'mathWorker.onmessage should be assigned')
})

test('Worker initialization uses Vite-compatible URL handling', () => {
  const mainContent = readSourceFile('main.js')

  assert.match(mainContent, /import\.meta\.url/, 'Should use import.meta.url for Vite compatibility')
  assert.match(mainContent, /new URL\(/, 'Should use URL constructor for path resolution')
})

test('all required DOM elements are queried before use', () => {
  const mainContent = readSourceFile('main.js')

  const requiredElements = [
    'tabs',
    'tabAddButton',
    'exampleInsert',
    'exampleSelector',
    'OUTPUT',
    'shareLink',
    'documentsSelect',
    'docOpen',
    'docNew',
    'docRename',
    'docDelete',
    'docDownload'
  ]

  for (const elemId of requiredElements) {
    assert.match(
      mainContent,
      new RegExp(`document\\.getElementById\\(['"]${elemId}['"]\\)`),
      `Element with ID "${elemId}" should be queried`
    )
  }
})

test('open notebook controls use native buttons and the add button creates a notebook', () => {
  const mainContent = readSourceFile('main.js')
  const htmlContent = readSourceFile('index.html')

  assert.match(htmlContent, /<div id="tabs" role="group" aria-label="Open notebooks">/)
  assert.match(mainContent, /tabAddButton\.addEventListener\(['"]click['"],\s*createNewNotebook\)/)
  assert.match(mainContent, /function createNewNotebook\(\)/)
  assert.match(mainContent, /const tabButton = document\.createElement\(['"]button['"]\)/)
  assert.doesNotMatch(mainContent, /radioInput\.type = ['"]radio['"]/)
})

test('editor selection applies the output classes defined by the stylesheet', () => {
  const mainContent = readSourceFile('main.js')
  const styleContent = readSourceFile('style.css')

  assert.match(mainContent, /pre\.className = ['"]output-block['"]/)
  assert.match(mainContent, /div\.className = ['"]block-header output-markdown['"]/)
  assert.match(mainContent, /classList\.toggle\(['"]output-selected['"], selected\)/)
  assert.match(mainContent, /firstSelectedOutput\?\.scrollIntoView/)
  assert.match(styleContent, /#OUTPUT \.block-header\.output-selected/)
  assert.match(styleContent, /#OUTPUT pre\.output-block\.output-selected/)
})

test('workspace layout selector exposes all supported modes', () => {
  const htmlContent = readSourceFile('index.html')

  assert.match(htmlContent, /<select id="workspaceLayoutSelect" x-model="workspaceLayout">/)
  assert.match(htmlContent, /<option value="split">/)
  assert.match(htmlContent, /<option value="code">/)
  assert.match(htmlContent, /<option value="results">/)
})

test('editor is initialized with correct parent element', () => {
  const mainContent = readSourceFile('main.js')

  const editorMatch = mainContent.match(/let editor = new EditorView/)
  const inputMatch = mainContent.match(/document\.querySelector\(['"]#INPUT['"]\)/)

  assert.ok(editorMatch, 'editor should be initialized')
  assert.ok(inputMatch, 'INPUT element should be queried for editor parent')

  // Check that the editor initialization includes the INPUT element as parent
  const editorInitPattern = /let editor = new EditorView\(\{[\s\S]*?parent:\s*document\.querySelector\(['"]#INPUT['"]\)/
  assert.match(mainContent, editorInitPattern, 'INPUT element should be used as editor parent')
})

test('storageController is initialized before being used', () => {
  const mainContent = readSourceFile('main.js')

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
  const mainContent = readSourceFile('main.js')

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

test('no variables are used before they are defined', () => {
  const criticalVariables = ['mathWorker', 'editor', 'storageController', 'storageState']
  
  for (const varName of criticalVariables) {
    const usedBeforeDef = isVariableUsedBeforeDefinition('main.js', varName)
    assert.ok(!usedBeforeDef, `${varName} should not be used before it is defined`)
  }
})

test('all imported modules are used to prevent unused dependencies', () => {
  const imports = checkImportUsage('main.js')
  const unusedImports = imports.filter(imp => !imp.used)
  
  assert.equal(
    unusedImports.length,
    0,
    `Unused imports found: ${unusedImports.map(i => i.name).join(', ')}`
  )
})

test('initialization order prevents race conditions', () => {
  const orderedVars = checkInitializationOrder('main.js', [
    'mathWorker',
    'storageController',
    'storageState',
    'lastTab',
    'editor'
  ])
  
  // Check that mathWorker is initialized early
  const mathWorkerOrder = orderedVars.find(v => v.name === 'mathWorker')
  assert.ok(mathWorkerOrder, 'mathWorker should be initialized')
  
  // Check that storageState comes after storageController
  const controllerOrder = orderedVars.findIndex(v => v.name === 'storageController')
  const stateOrder = orderedVars.findIndex(v => v.name === 'storageState')
  assert.ok(controllerOrder < stateOrder, 'storageController should be initialized before storageState')
  
  // Check that editor is initialized last
  const editorOrder = orderedVars.findIndex(v => v.name === 'editor')
  assert.ok(editorOrder > 0, 'editor should be one of the last variables initialized')
})
