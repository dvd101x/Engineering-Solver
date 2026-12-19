# Testing Guide

## Overview

This project uses Node.js's built-in `test` runner with strict assertions to validate code behavior and prevent regressions. All tests are located in the `test/` directory and can be run with:

```bash
npm test
```

## Test Files

### Core Module Tests

- **`blockExecution.test.js`**: Tests for block execution and line mapping
- **`executionState.test.js`**: Tests for execution state management
- **`mathExpressions.test.js`**: Tests for math expression parsing and evaluation
- **`storageV2.test.js`**: Tests for document storage, recovery, and cleanup
- **`fluidProperties.test.js`**: Tests for thermodynamic property calculations

### Integration Tests

- **`main.test.js`**: Tests for main.js initialization and global variable setup
  - Validates Worker initialization
  - Checks proper initialization order of dependencies
  - Verifies DOM element queries
  - Ensures event listeners reference defined variables
  - Prevents unused imports

## Writing Tests

### Test Structure

```javascript
import test from 'node:test'
import assert from 'node:assert/strict'

test('description of what is being tested', () => {
  // Arrange: Set up test data
  const input = { /* ... */ }
  
  // Act: Execute the code being tested
  const result = functionUnderTest(input)
  
  // Assert: Verify the results
  assert.deepEqual(result, expectedOutput)
})
```

### Common Assertions

```javascript
assert.equal(actual, expected)              // Loose equality
assert.strictEqual(actual, expected)        // Strict equality
assert.deepEqual(actual, expected)          // Deep object comparison
assert.ok(value)                            // Truthy assertion
assert.match(string, regex)                 // String regex match
assert.throws(() => fn())                   // Expects function to throw
```

## Preventing Initialization Errors

The main.test.js suite specifically prevents errors like "ReferenceError: mathWorker is not defined" by validating:

### 1. Worker Initialization
- Tests verify Worker is created with correct Vite-compatible syntax
- Checks that Worker uses `import.meta.url` for path resolution
- Validates Worker is initialized as module type

### 2. Order of Initialization
- Tests verify that variables are defined before they're used
- Ensures storage controller is initialized before accessing its state
- Checks that Worker is created before message handlers reference it

### 3. DOM Element Queries
- Tests verify all required DOM elements are queried
- Checks that DOM queries happen before elements are used in event listeners
- Prevents errors from missing or null DOM elements

### 4. Event Listener Setup
- Tests validate that all variables referenced in event listeners are initialized
- Checks that no undefined variables are accessed
- Verifies proper scoping of event handler functions

### 5. Module Imports
- Tests check that all imported modules are actually used
- Prevents unused dependencies that could cause build issues
- Validates import statements match actual usage

## Running Tests

### Run All Tests
```bash
npm test
```

### Run Specific Test File
```bash
node --test test/main.test.js
```

### Run Tests with Output
```bash
npm test 2>&1 | grep -E "✔|✖|passing|failing"
```

## Test Results

A successful test run should show:
- ✔ marks for passing tests
- Summary showing all tests passed
- Example: `ℹ pass 31 ℹ fail 0`

If any tests fail, the output will show:
- ✖ marks for failing tests
- Error messages with assertion details
- Stack traces if applicable

## Common Test Failures and Fixes

### "mathWorker is not defined"
**Cause**: Worker not initialized in main.js
**Fix**: Add `const mathWorker = new Worker(...)` near the top of main.js, before any functions that use it

### "Cannot read properties of undefined"
**Cause**: DOM element not queried or not found
**Fix**: Verify `document.getElementById()` or `querySelector()` is called early, and element exists in HTML

### "ReferenceError: X is not defined"
**Cause**: Variable used before declaration
**Fix**: Move variable declaration earlier in the file, before any references

### Ordering Issues
**Cause**: Code depends on initialization order
**Fix**: Review test output showing which initialization failed, then reorder declarations accordingly

## Best Practices

1. **Test Early Dependencies First**: Place initialization of core modules (like Worker) early in test execution

2. **Document Dependencies**: Add comments explaining why certain code must be ordered in a specific way

3. **Use Descriptive Test Names**: Test names should clearly describe what they're validating

4. **Test File Structure**: Organize tests by module/feature, not by test type

5. **Separate Unit and Integration Tests**: 
   - Unit tests: Test individual functions
   - Integration tests: Test interactions between modules

6. **Avoid Test Interdependencies**: Each test should be independent and not rely on other tests

7. **Mock External Dependencies**: Use mock implementations for browser APIs, file I/O, etc.

## CI/CD Integration

Tests should be run before commits to prevent regressions:

```bash
# In a pre-commit hook or CI pipeline
npm test || exit 1
npm run build || exit 1
```

## Maintenance

- Review tests when modifying initialization code
- Add tests for new global variables or initialization steps
- Update test expectations when intentionally changing behavior
- Keep test assertions specific and meaningful

## Resources

- [Node.js Test Runner Documentation](https://nodejs.org/api/test.html)
- [Assert Module Documentation](https://nodejs.org/api/assert.html)
