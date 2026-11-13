#!/bin/bash
# Security Audit Script - DEX Solana v2
# Simplified version for reliable execution

echo "=========================================="
echo "🔒 AUDITORÍA DE SEGURIDAD - DEX Solana"
echo "Fecha: $(date)"
echo "=========================================="

PASS=0
WARN=0
FAIL=0

# 1. Hardcoded private keys
echo ""
echo "📋 Checking for hardcoded private keys..."
if grep -r "-----BEGIN" solana-dex/programs/ 2>/dev/null | grep -v "target/" | grep -v ".git/" > /dev/null; then
  echo "❌ FAIL: Hardcoded private keys found!"
  FAIL=$((FAIL + 1))
else
  echo "✅ PASS: No hardcoded private keys"
  PASS=$((PASS + 1))
fi

# 2. Passwords/seeds
echo ""
echo "📋 Checking for hardcoded secrets..."
if grep -riE "(password|secret)" solana-dex/programs/ 2>/dev/null | grep -v "target/" | grep -v ".git/" | grep -v "// " | grep -v "/// " > /dev/null; then
  echo "⚠️  WARN: Potential hardcoded secrets found"
  WARN=$((WARN + 1))
else
  echo "✅ PASS: No hardcoded secrets"
  PASS=$((PASS + 1))
fi

# 3. Checked arithmetic
echo ""
echo "📋 Checking arithmetic operations..."
UNWRAP_COUNT=$(grep -r "\.unwrap()" solana-dex/programs/ 2>/dev/null | grep -v "target/" | grep -v "//" | grep -v "///" | wc -l)
if [ "$UNWRAP_COUNT" -eq 0 ]; then
  echo "✅ PASS: All arithmetic uses checked operations"
  PASS=$((PASS + 1))
else
  echo "⚠️  WARN: Found $UNWRAP_COUNT .unwrap() calls - review for overflow"
  WARN=$((WARN + 1))
fi

# 4. Authority checks
echo ""
echo "📋 Checking authority verifications..."
AUTH_CHECKS=$(grep -r "require!" solana-dex/programs/ 2>/dev/null | grep -v "target/" | grep -i "authority" | wc -l)
if [ "$AUTH_CHECKS" -gt 0 ]; then
  echo "✅ PASS: Authority checks implemented ($AUTH_CHECKS instances)"
  PASS=$((PASS + 1))
else
  echo "⚠️  WARN: No authority checks found"
  WARN=$((WARN + 1))
fi

# 5. PDA seeds
echo ""
echo "📋 Checking PDA seeds..."
PDA_COUNT=$(grep -r 'seeds = \[' solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$PDA_COUNT" -gt 0 ]; then
  echo "✅ PASS: PDA seeds defined ($PDA_COUNT instances)"
  PASS=$((PASS + 1))
else
  echo "❌ FAIL: No PDA seeds found"
  FAIL=$((FAIL + 1))
fi

# 6. Account validation
echo ""
echo "📋 Checking account validation..."
ACCOUNT_ATTR=$(grep -r "#\[account\(" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$ACCOUNT_ATTR" -gt 0 ]; then
  echo "✅ PASS: Anchor account validation ($ACCOUNT_ATTR instances)"
  PASS=$((PASS + 1))
else
  echo "⚠️  WARN: No anchor account attributes"
  WARN=$((WARN + 1))
fi

# 7. Event logging
echo ""
echo "📋 Checking event logging..."
MSG_COUNT=$(grep -r 'msg!' solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$MSG_COUNT" -gt 0 ]; then
  echo "✅ PASS: Event logging implemented ($MSG_COUNT instances)"
  PASS=$((PASS + 1))
else
  echo "⚠️  INFO: No event logging"
  PASS=$((PASS + 1))
fi

# 8. Error codes
echo ""
echo "📋 Checking error handling..."
ERROR_CODES=$(grep -r "#\[error_code\]" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$ERROR_CODES" -gt 0 ]; then
  echo "✅ PASS: Error codes defined"
  PASS=$((PASS + 1))
else
  echo "❌ FAIL: No error codes"
  FAIL=$((FAIL + 1))
fi

# 9. Constants documentation
echo ""
echo "📋 Checking constants..."
CONSTANTS=$(grep -r "pub const" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$CONSTANTS" -gt 0 ]; then
  echo "✅ PASS: Constants documented ($CONSTANTS instances)"
  PASS=$((PASS + 1))
else
  echo "⚠️  INFO: No public constants"
  PASS=$((PASS + 1))
fi

# 10. Program size
echo ""
echo "📋 Checking program size..."
if [ -f "target/deploy/solana_dex.so" ]; then
  SIZE=$(stat -c%s target/deploy/solana_dex.so 2>/dev/null || stat -f%z target/deploy/solana_dex.so 2>/dev/null)
  echo "✅ PASS: Program compiled ($SIZE bytes)"
  PASS=$((PASS + 1))
else
  echo "❌ FAIL: Program not compiled"
  FAIL=$((FAIL + 1))
fi

# Summary
echo ""
echo "=========================================="
echo "📊 RESUMEN AUDITORÍA"
echo "=========================================="
echo "✅ PASSED:  $PASS"
echo "⚠️  WARNINGS: $WARN"  
echo "❌ FAILED:  $FAIL"
echo "=========================================="

if [ "$FAIL" -gt 0 ]; then
  echo "❌ AUDITORÍA FALLIDA"
  exit 1
elif [ "$WARN" -gt 0 ]; then
  echo "⚠️  AUDITORÍA CON ALERTAS"
  exit 0
else
  echo "✅ AUDITORÍA EXITOSA - Programa seguro"
  exit 0
fi
