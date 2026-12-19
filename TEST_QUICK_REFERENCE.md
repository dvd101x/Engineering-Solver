# Quick Reference: Running Tests

## Basic Commands

```bash
# Run all tests
npm test

# Run specific test file
node --test test/main.test.js

# Run with better formatting
npm test 2>&1 | grep -E "^✔|^✖|tests|pass|fail"
```

## Expected Output

```
✔ 34 tests passing
ℹ pass 34 ℹ fail 0
Duration: ~1.7 seconds
```

## Test Files

| File | Purpose | Tests |
|------|---------|-------|
| blockExecution.test.js | Block parsing and execution | 5 |
| executionState.test.js | Execution state management | 1 |
| fluidProperties.test.js | Thermodynamic properties | 2 |
| mathExpressions.test.js | Math expression parsing | 1 |
| storageV2.test.js | Document storage & recovery | 3 |
| **main.test.js** | **Main module initialization** | **15** |
| **test-utils.js** | **Test utility functions** | - |

## Recent Fixes

### 1. Document Storage Issues (3 tests fixed)
- Closed documents now persist in catalog
- Orphaned documents are recovered
- Empty documents are cleaned up

### 2. Worker Initialization (mathWorker is not defined)
- Added: `const mathWorker = new Worker(...)`
- Prevents: ReferenceError in main.js

### 3. Initialization Order Tests (15 new tests)
- Validates variable initialization order
- Prevents: Use-before-definition errors
- Checks: DOM elements, event listeners, storage

## Common Issues & Fixes

| Issue | Cause | Test |
|-------|-------|------|
| `mathWorker is not defined` | Worker not initialized | main.js:204, 510 |
| Document loss | Storage not synced | storageV2 |
| DOM element null | Query before element exists | main.js |
| Event listener error | Variable not initialized | main.js |
| Unused imports | Dead code | main.js |

## Utilities Available

```javascript
import { 
  readSourceFile,
  isVariableUsedBeforeDefinition,
  checkImportUsage,
  findVariableDefinition,
  checkInitializationOrder
} from './test-utils.js'
```

## Documentation

- **TESTING.md** - Full testing guide
- **test-utils.js** - Utility functions reference
- **main.test.js** - 15 initialization tests

---

For detailed information, see: [TESTING.md](./TESTING.md)
