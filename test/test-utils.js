import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.join(__dirname, '..')

/**
 * Read the content of a source file
 * @param {string} filename - The filename relative to project root
 * @returns {string} The file content
 */
export function readSourceFile(filename) {
  return fs.readFileSync(path.join(projectRoot, filename), 'utf-8')
}

/**
 * Find all matches of a pattern in a file
 * @param {string} filename - The filename relative to project root
 * @param {RegExp} pattern - The pattern to search for
 * @returns {Array<string>} Array of matches
 */
export function findMatches(filename, pattern) {
  const content = readSourceFile(filename)
  const globalPattern = new RegExp(pattern.source, 'g' + (pattern.flags.includes('g') ? '' : ''))
  return content.match(globalPattern) || []
}

/**
 * Check if a variable is defined in a file
 * @param {string} filename - The filename relative to project root
 * @param {string} variableName - The variable name to search for
 * @returns {boolean} True if the variable is defined
 */
export function isVariableDefined(filename, variableName) {
  const content = readSourceFile(filename)
  const pattern = new RegExp(`\\b(const|let|var)\\s+${variableName}\\b`, 'm')
  return pattern.test(content)
}

/**
 * Find the index of a variable definition in a file
 * @param {string} filename - The filename relative to project root
 * @param {string} variableName - The variable name to search for
 * @returns {number} The index where the variable is defined, or -1 if not found
 */
export function findVariableDefinition(filename, variableName) {
  const content = readSourceFile(filename)
  const pattern = new RegExp(`\\b(const|let|var)\\s+${variableName}\\b`)
  const match = content.match(pattern)
  if (!match) return -1
  return content.indexOf(match[0])
}

/**
 * Find all references to a variable in a file (excluding the definition)
 * @param {string} filename - The filename relative to project root
 * @param {string} variableName - The variable name to search for
 * @returns {Array<number>} Array of indices where the variable is referenced
 */
export function findVariableReferences(filename, variableName) {
  const content = readSourceFile(filename)
  const pattern = new RegExp(`\\b${variableName}\\b`, 'g')
  const matches = []
  let match
  while ((match = pattern.exec(content)) !== null) {
    matches.push(match.index)
  }
  return matches
}

/**
 * Check if a variable is used before it's defined
 * @param {string} filename - The filename relative to project root
 * @param {string} variableName - The variable name to check
 * @returns {boolean} True if the variable is used before definition
 */
export function isVariableUsedBeforeDefinition(filename, variableName) {
  const defIndex = findVariableDefinition(filename, variableName)
  if (defIndex === -1) return true // Variable not defined at all
  
  const references = findVariableReferences(filename, variableName)
  return references.some(refIndex => refIndex < defIndex)
}

/**
 * Find all function definitions in a file
 * @param {string} filename - The filename relative to project root
 * @returns {Array<{name: string, index: number}>} Array of function definitions
 */
export function findFunctions(filename) {
  const content = readSourceFile(filename)
  const pattern = /(?:function|const)\s+(\w+)\s*(?:=\s*)?(?:\(|function)/g
  const functions = []
  let match
  while ((match = pattern.exec(content)) !== null) {
    functions.push({
      name: match[1],
      index: match.index
    })
  }
  return functions
}

/**
 * Check if all imports are used in a file
 * @param {string} filename - The filename relative to project root
 * @returns {Array<{name: string, used: boolean}>} Array of imports with usage status
 */
export function checkImportUsage(filename) {
  const content = readSourceFile(filename)
  const importPattern = /import\s+(?:{([^}]+)}|(\w+))\s+from/g
  const imports = []
  let match
  
  while ((match = importPattern.exec(content)) !== null) {
    const importedItems = match[1] || match[2]
    const items = match[1] 
      ? importedItems.split(',').map(s => s.trim()).map(s => s.split(/\s+as\s+/)[1] || s.split(/\s+as\s+/)[0])
      : [importedItems.trim()]
    
    for (const item of items) {
      if (!item) continue
      const isUsed = new RegExp(`\\b${item}\\b(?!\\s*=)`).test(content.slice(match.index + match[0].length))
      imports.push({
        name: item,
        used: isUsed
      })
    }
  }
  
  return imports
}

/**
 * Find all global variable declarations
 * @param {string} filename - The filename relative to project root
 * @returns {Array<{name: string, type: string, index: number}>} Array of global variables
 */
export function findGlobalVariables(filename) {
  const content = readSourceFile(filename)
  const pattern = /^\s*(const|let|var)\s+(\w+)/gm
  const variables = []
  let match
  
  while ((match = pattern.exec(content)) !== null) {
    variables.push({
      name: match[2],
      type: match[1],
      index: match.index
    })
  }
  
  return variables
}

/**
 * Check initialization order of multiple variables
 * @param {string} filename - The filename relative to project root
 * @param {Array<string>} variableNames - Variable names to check
 * @returns {Array<{name: string, index: number}>} Variables sorted by definition order
 */
export function checkInitializationOrder(filename, variableNames) {
  const content = readSourceFile(filename)
  const results = []
  
  for (const varName of variableNames) {
    const pattern = new RegExp(`\\b(const|let|var)\\s+${varName}\\b`)
    const match = content.match(pattern)
    if (match) {
      results.push({
        name: varName,
        index: content.indexOf(match[0])
      })
    }
  }
  
  return results.sort((a, b) => a.index - b.index)
}
