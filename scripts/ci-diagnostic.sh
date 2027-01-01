#!/bin/bash

# =============================================================================
# CI/CD Diagnostic Script
# =============================================================================
# This script checks the project for potential CI/CD issues
# Run this locally before committing changes
# =============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$SCRIPT_DIR/.."

echo "============================================================================="
echo "CI/CD Diagnostic - DEX Solana"
echo "============================================================================="
echo ""

# =============================================================================
# 1. Environment Checks
# =============================================================================
echo "[1/10] Checking Environment..."

# Check Rust
if command -v rustc &> /dev/null; then
    RUST_VERSION=$(rustc --version)
    echo "✅ Rust installed: $RUST_VERSION"
else
    echo "❌ Rust not installed"
fi

# Check Cargo
if command -v cargo &> /dev/null; then
    CARGO_VERSION=$(cargo --version)
    echo "✅ Cargo installed: $CARGO_VERSION"
else
    echo "❌ Cargo not installed"
fi

# Check Solana
if command -v solana &> /dev/null; then
    SOLANA_VERSION=$(solana --version)
    echo "✅ Solana CLI installed: $SOLANA_VERSION"
else
    echo "❌ Solana CLI not installed"
fi

# Check Anchor
if command -v anchor &> /dev/null; then
    ANCHOR_VERSION=$(anchor --version)
    echo "✅ Anchor CLI installed: $ANCHOR_VERSION"
else
    echo "❌ Anchor CLI not installed"
fi

# Check Node.js
if command -v node &> /dev/null; then
    NODE_VERSION=$(node --version)
    echo "✅ Node.js installed: $NODE_VERSION"
else
    echo "❌ Node.js not installed"
fi

# Check Yarn
if command -v yarn &> /dev/null; then
    YARN_VERSION=$(yarn --version)
    echo "✅ Yarn installed: $YARN_VERSION"
else
    echo "⚠️  Yarn not installed (npm will be used)"
fi

echo ""

# =============================================================================
# 2. Repository Structure Checks
# =============================================================================
echo "[2/10] Checking Repository Structure..."

# Required directories
REQUIRED_DIRS=(
    "solana-dex"
    "web"
    "@docs"
)

for dir in "${REQUIRED_DIRS[@]}"; do
    if [ -d "$PROJECT_ROOT/$dir" ]; then
        echo "✅ Directory exists: $dir"
    else
        echo "❌ Directory missing: $dir"
    fi
done

# Required files
REQUIRED_FILES=(
    "solana-dex/Cargo.toml"
    "solana-dex/Anchor.toml"
    "solana-dex/programs/solana-dex/src/lib.rs"
    "solana-dex/tests/solana-dex.ts"
    "web/package.json"
    "web/tsconfig.json"
    "README.md"
)

for file in "${REQUIRED_FILES[@]}"; do
    if [ -f "$PROJECT_ROOT/$file" ]; then
        echo "✅ File exists: $file"
    else
        echo "❌ File missing: $file"
    fi
done

echo ""

# =============================================================================
# 3. Configuration Files Validation
# =============================================================================
echo "[3/10] Validating Configuration Files..."

# Check Cargo.toml
if [ -f "$PROJECT_ROOT/solana-dex/Cargo.toml" ]; then
    echo "✅ Cargo.toml found"
    
    # Check for workspace configuration
    if grep -q "\[workspace\]" "$PROJECT_ROOT/solana-dex/Cargo.toml"; then
        echo "✅ Workspace configuration present"
    else
        echo "⚠️  No workspace configuration in Cargo.toml"
    fi
    
    # Check for release profile
    if grep -q "\[profile.release\]" "$PROJECT_ROOT/solana-dex/Cargo.toml"; then
        echo "✅ Release profile configured"
    else
        echo "⚠️  No release profile in Cargo.toml"
    fi
fi

# Check Anchor.toml
if [ -f "$PROJECT_ROOT/solana-dex/Anchor.toml" ]; then
    echo "✅ Anchor.toml found"
    
    # Check for program configuration
    if grep -q "\[programs" "$PROJECT_ROOT/solana-dex/Anchor.toml"; then
        echo "✅ Programs configuration present"
    else
        echo "⚠️  No programs configuration in Anchor.toml"
    fi
else
    echo "❌ Anchor.toml missing"
fi

# Check web/package.json
if [ -f "$PROJECT_ROOT/web/package.json" ]; then
    echo "✅ web/package.json found"
    
    # Check for build script
    if grep -q '"build"' "$PROJECT_ROOT/web/package.json"; then
        echo "✅ Build script present"
    else
        echo "⚠️  No build script in web/package.json"
    fi
else
    echo "❌ web/package.json missing"
fi

echo ""

# =============================================================================
# 4. Source Code Validation
# =============================================================================
echo "[4/10] Validating Source Code..."

# Check for hardcoded values in lib.rs
if [ -f "$PROJECT_ROOT/solana-dex/programs/solana-dex/src/lib.rs" ]; then
    # Check for hardcoded private keys
    if grep -qi "2zV\|private.*key\|secret.*key" "$PROJECT_ROOT/solana-dex/programs/solana-dex/src/lib.rs"; then
        echo "⚠️  Potential hardcoded keys found in lib.rs"
    else
        echo "✅ No hardcoded keys detected in lib.rs"
    fi
    
    # Check for PDA usage
    if grep -q "seeds = \[" "$PROJECT_ROOT/solana-dex/programs/solana-dex/src/lib.rs"; then
        echo "✅ PDA seeds defined"
    else
        echo "⚠️  No PDA seeds found in lib.rs"
    fi
    
    # Check for checked arithmetic
    if grep -q "checked_add\|checked_sub\|checked_mul\|checked_div" "$PROJECT_ROOT/solana-dex/programs/solana-dex/src/lib.rs"; then
        echo "✅ Checked arithmetic operations used"
    else
        echo "⚠️  No checked arithmetic operations found"
    fi
    
    # Check for overflow protection
    if grep -q "ErrorCode::ArithmeticOverflow" "$PROJECT_ROOT/solana-dex/programs/solana-dex/src/lib.rs"; then
        echo "✅ Arithmetic overflow error code defined"
    else
        echo "⚠️  No arithmetic overflow error code"
    fi
fi

# Check for code smell in web/lib
if [ -d "$PROJECT_ROOT/web/lib" ]; then
    # Check for console.log statements
    if grep -r "console\.log" "$PROJECT_ROOT/web/lib" 2>/dev/null | grep -v "node_modules" | head -5; then
        echo "⚠️  Console.log statements found in web/lib"
    else
        echo "✅ No console.log statements in web/lib"
    fi
fi

echo ""

# =============================================================================
# 5. Environment Variables Check
# =============================================================================
echo "[5/10] Checking Environment Variables..."

# Check for .env.example
if [ -f "$PROJECT_ROOT/web/.env.example" ]; then
    echo "✅ .env.example found"
    
    # Count required variables
    if grep -q "NEXT_PUBLIC_DEX_PROGRAM_ID" "$PROJECT_ROOT/web/.env.example"; then
        echo "✅ Program ID variable defined"
    else
        echo "⚠️  Program ID variable missing"
    fi
    
    if grep -q "NEXT_PUBLIC_RPC_URL" "$PROJECT_ROOT/web/.env.example"; then
        echo "✅ RPC URL variable defined"
    else
        echo "⚠️  RPC URL variable missing"
    fi
    
    if grep -q "NEXT_PUBLIC_TOKEN_A_MINT" "$PROJECT_ROOT/web/.env.example"; then
        echo "✅ Token A Mint variable defined"
    else
        echo "⚠️  Token A Mint variable missing"
    fi
    
    if grep -q "NEXT_PUBLIC_TOKEN_B_MINT" "$PROJECT_ROOT/web/.env.example"; then
        echo "✅ Token B Mint variable defined"
    else
        echo "⚠️  Token B Mint variable missing"
    fi
else
    echo "❌ .env.example missing"
fi

# Check for .env.local (should exist for local development)
if [ -f "$PROJECT_ROOT/web/.env.local" ]; then
    echo "⚠️  .env.local exists (should not be committed)"
    echo "   Check that .env.local is in .gitignore"
else
    echo "ℹ️  .env.local not found (expected for CI/CD)"
fi

echo ""

# =============================================================================
# 6. Build Configuration Checks
# =============================================================================
echo "[6/10] Checking Build Configuration..."

# Check web/tsconfig.json
if [ -f "$PROJECT_ROOT/web/tsconfig.json" ]; then
    echo "✅ tsconfig.json found"
    
    # Check for strict mode
    if grep -q '"strict": true' "$PROJECT_ROOT/web/tsconfig.json"; then
        echo "✅ TypeScript strict mode enabled"
    else
        echo "⚠️  TypeScript strict mode not enabled"
    fi
    
    # Check for noEmit
    if grep -q '"noEmit": true' "$PROJECT_ROOT/web/tsconfig.json"; then
        echo "✅ noEmit enabled (Next.js standard)"
    else
        echo "ℹ️  noEmit not explicitly set"
    fi
fi

# Check for next.config.js
if [ -f "$PROJECT_ROOT/web/next.config.js" ]; then
    echo "✅ next.config.js found"
    
    # Check for typescript.ignoreBuildErrors
    if grep -q "ignoreBuildErrors" "$PROJECT_ROOT/web/next.config.js"; then
        echo "⚠️  TypeScript build errors are ignored (might hide issues)"
    else
        echo "✅ TypeScript build errors not ignored"
    fi
elif [ -f "$PROJECT_ROOT/web/next.config.ts" ]; then
    echo "✅ next.config.ts found"
else
    echo "⚠️  Next.js config file not found"
fi

echo ""

# =============================================================================
# 7. Test Files Validation
# =============================================================================
echo "[7/10] Validating Test Files..."

# Check for test files
TEST_FILES=(
    "$PROJECT_ROOT/solana-dex/tests/solana-dex.ts"
    "$PROJECT_ROOT/solana-dex/tests/security-tests.ts"
)

for test_file in "${TEST_FILES[@]}"; do
    if [ -f "$test_file" ]; then
        TEST_SIZE=$(wc -l < "$test_file")
        echo "✅ Test file found: $(basename $test_file) ($TEST_SIZE lines)"
    else
        echo "⚠️  Test file missing: $(basename $test_file)"
    fi
done

# Check for Rust unit tests
if [ -f "$PROJECT_ROOT/solana-dex/programs/solana-dex/src/fees.rs" ]; then
    if grep -q "#\[cfg(test)\]" "$PROJECT_ROOT/solana-dex/programs/solana-dex/src/fees.rs"; then
        TEST_COUNT=$(grep -c "#\[test\]" "$PROJECT_ROOT/solana-dex/programs/solana-dex/src/fees.rs")
        echo "✅ Rust unit tests found ($TEST_COUNT tests)"
    else
        echo "⚠️  No Rust unit tests in fees.rs"
    fi
fi

echo ""

# =============================================================================
# 8. Security Checks
# =============================================================================
echo "[8/10] Running Security Checks..."

# Check for secrets in code
echo "  Checking for hardcoded secrets..."
SECRET_PATTERNS=(
    "sk_test\|sk_live\|private_key\|secret_key"
    "0x[a-fA-F0-9]{64}"
    "2zV[a-zA-Z0-9]{40,}"
)

for pattern in "${SECRET_PATTERNS[@]}"; do
    if grep -rE "$pattern" "$PROJECT_ROOT/solana-dex/programs/" 2>/dev/null | grep -v "target/" | head -1; then
        echo "  ⚠️  Potential secret found matching pattern: $pattern"
    fi
done

# Check for weak crypto
if grep -rE "(md5|sha1|sha256)" "$PROJECT_ROOT/solana-dex/programs/" 2>/dev/null | grep -v "target/" | head -1; then
    echo "  ⚠️  Weak crypto hash found"
else
    echo "  ✅ No weak crypto detected"
fi

# Check for unchecked conversions
if grep -r "as u64\|as u128" "$PROJECT_ROOT/solana-dex/programs/solana-dex/src/" 2>/dev/null | grep -v "target/" | head -3; then
    echo "  ⚠️  Type casts found (verify they are safe)"
else
    echo "  ✅ No dangerous type casts found"
fi

echo ""

# =============================================================================
# 9. Dependency Vulnerability Check
# =============================================================================
echo "[9/10] Checking Dependencies..."

# Check for package-lock.json
if [ -f "$PROJECT_ROOT/web/package-lock.json" ]; then
    echo "✅ web/package-lock.json found"
else
    echo "⚠️  web/package-lock.json missing"
fi

if [ -f "$PROJECT_ROOT/solana-dex/package-lock.json" ]; then
    echo "✅ solana-dex/package-lock.json found"
else
    echo "⚠️  solana-dex/package-lock.json missing"
fi

# Check for outdated packages (requires npm)
if command -v npm &> /dev/null; then
    echo "  Checking web dependencies..."
    cd "$PROJECT_ROOT/web"
    if npm outdated 2>/dev/null | grep -q "latest"; then
        OUTDATED_COUNT=$(npm outdated 2>/dev/null | grep "latest" | wc -l)
        echo "  ⚠️  $OUTDATED_COUNT outdated packages found in web"
    else
        echo "  ✅ No outdated packages in web"
    fi
    cd "$SCRIPT_DIR/.."
fi

echo ""

# =============================================================================
# 10. CI/CD Workflow Validation
# =============================================================================
echo "[10/10] Validating CI/CD Workflows..."

if [ -d "$PROJECT_ROOT/.github/workflows" ]; then
    echo "✅ .github/workflows directory exists"
    
    WORKFLOW_FILES=(
        "ci.yml"
        "release.yml"
        "security.yml"
    )
    
    for workflow in "${WORKFLOW_FILES[@]}"; do
        if [ -f "$PROJECT_ROOT/.github/workflows/$workflow" ]; then
            echo "✅ Workflow found: $workflow"
            
            # Validate YAML syntax
            if command -v yamllint &> /dev/null; then
                yamllint "$PROJECT_ROOT/.github/workflows/$workflow" >/dev/null 2>&1 || \
                    echo "  ⚠️  yamllint warnings in $workflow"
            fi
        else
            echo "⚠️  Workflow missing: $workflow"
        fi
    done
else
    echo "⚠️  .github/workflows directory not found"
fi

echo ""

# =============================================================================
# Summary
# =============================================================================
echo "============================================================================="
echo "DIAGNOSTIC COMPLETE"
echo "============================================================================="
echo ""
echo "Check the output above for:"
echo "  ✅ - Items that passed"
echo "  ⚠️ - Items that need attention"
echo "  ❌ - Items that are missing or failed"
echo ""
echo "Run the following commands to address issues:"
echo ""
echo "  # Fix Rust formatting"
echo "  cargo fmt --all"
echo ""
echo "  # Run Rust clippy"
echo "  cargo clippy -- -D warnings"
echo ""
echo "  # Fix TypeScript formatting"
echo "  cd web && yarn lint --fix"
echo ""
echo "  # Build frontend"
echo "  cd web && yarn build"
echo ""
echo "  # Build program"
echo "  cd solana-dex && anchor build"
echo ""
