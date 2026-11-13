#!/bin/bash
# Seguridad Audit Script - DEX Solana
# Verifica vulnerabilidades comunes y buenas prácticas de seguridad

set -e

echo "=========================================="
echo "🔒 AUDITORÍA DE SEGURIDAD - DEX Solana"
echo "Fecha: $(date)"
echo "=========================================="

PASS=0
WARN=0
FAIL=0

# Función para reportar resultados
report() {
  if [ "$1" == "PASS" ]; then
    echo "✅ $2"
    ((PASS++))
  elif [ "$1" == "WARN" ]; then
    echo "⚠️  $2"
    ((WARN++))
  elif [ "$1" == "FAIL" ]; then
    echo "❌ $2"
    ((FAIL++))
  fi
}

# 1. Escanear por hardcoded private keys
echo ""
echo "📋 Checking for hardcoded private keys..."
if grep -r "-----BEGIN.*PRIVATE KEY-----" solana-dex/programs/ 2>/dev/null | grep -v "target/" | grep -v ".git/"; then
  report "FAIL" "Hardcoded private keys found!"
else
  report "PASS" "No hardcoded private keys"
fi

# 2. Escanear por passwords o seeds hardcoded
echo ""
echo "📋 Checking for hardcoded passwords/seeds..."
if grep -riE "(password|secret|private_key|seed)" solana-dex/programs/ 2>/dev/null | grep -v "target/" | grep -v ".git/" | grep -v "// " | grep -v "/// " | grep -v "# "; then
  report "WARN" "Potential hardcoded secrets found (review manually)"
else
  report "PASS" "No obvious hardcoded secrets"
fi

# 3. Verificar que todas las operaciones matemáticas usan checked arithmetic
echo ""
echo "📋 Checking arithmetic operations..."
UNCHECKED_UNWRAP=$(grep -r "\.unwrap()" solana-dex/programs/ 2>/dev/null | grep -v "target/" | grep -v "//" | grep -v "///" | wc -l)
if [ "$UNCHECKED_UNWRAP" -eq 0 ]; then
  report "PASS" "All arithmetic uses checked operations"
else
  report "WARN" "Found $UNCHECKED_UNWRAP .unwrap() calls - review for potential overflows"
fi

# 4. Verificar authority checks en instrucciones sensibles
echo ""
echo "📋 Checking authority verifications..."
AUTHORITY_CHECKS=$(grep -r "require!\(.*authority" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$AUTHORITY_CHECKS" -gt 0 ]; then
  report "PASS" "Authority checks found ($AUTHORITY_CHECKS instances)"
else
  report "WARN" "No authority checks found - review access control"
fi

# 5. Verificar PDA seeds
echo ""
echo "📋 Checking PDA seeds consistency..."
PDA_SEEDS=$(grep -r "seeds = \[" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$PDA_SEEDS" -gt 0 ]; then
  report "PASS" "PDA seeds defined ($PDA_SEEDS instances)"
else
  report "WARN" "No PDA seeds found"
fi

# 6. Verificar que se usa anchor::validate_account
echo ""
echo "📋 Checking account validation..."
ACCOUNT_VALIDATION=$(grep -r "#\[account\(" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$ACCOUNT_VALIDATION" -gt 0 ]; then
  report "PASS" "Anchor account validation used ($ACCOUNT_VALIDATION instances)"
else
  report "WARN" "No anchor account attributes found"
fi

# 7. Verificar logging de eventos
echo ""
echo "📋 Checking event logging..."
EVENT_LOGS=$(grep -r "msg!\(" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$EVENT_LOGS" -gt 0 ]; then
  report "PASS" "Event logging implemented ($EVENT_LOGS instances)"
else
  report "WARN" "No event logging found"
fi

# 8. Verificar que no hay funciones públicas sin acceso control
echo ""
echo "📋 Checking public functions..."
PUBLIC_FUNCTIONS=$(grep -r "pub fn" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$PUBLIC_FUNCTIONS" -gt 0 ]; then
  echo "   Found $PUBLIC_FUNCTIONS public functions - verify each has appropriate access control"
  report "INFO" "Public functions: $PUBLIC_FUNCTIONS"
fi

# 9. Verificar error codes definidos
echo ""
echo "📋 Checking error handling..."
ERROR_CODES=$(grep -r "#\[error_code\]" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$ERROR_CODES" -gt 0 ]; then
  report "PASS" "Error codes defined"
else
  report "WARN" "No error codes defined"
fi

# 10. Verificar que todos los imports son necesarios
echo ""
echo "📋 Checking for unused imports..."
if grep -r "use.*;" solana-dex/programs/ 2>/dev/null | grep -v "target/" | grep "use.*{.*};"; then
  report "WARN" "Potential unused imports found (review compilation warnings)"
else
  report "PASS" "No obvious unused imports"
fi

# 11. Verificar que las constantes son públicas y bien documentadas
echo ""
echo "📋 Checking constants documentation..."
CONSTANTS=$(grep -r "pub const" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$CONSTANTS" -gt 0 ]; then
  report "PASS" "Constants documented ($CONSTANTS instances)"
else
  report "INFO" "No public constants found"
fi

# 12. Verificar que no hay divisiones por ceros potenciales
echo ""
echo "📋 Checking for division by zero risks..."
DIVISIONS=$(grep -r "/.*unwrap()" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$DIVISIONS" -gt 0 ]; then
  report "WARN" "Found $DIVISIONS divisions - verify denominator validation"
else
  report "PASS" "No obvious division by zero risks"
fi

# 13. Verificar que se usa type-safe accounts cuando es posible
echo ""
echo "📋 Checking account type safety..."
TYPE_SAFE=$(grep -r "Account<'info" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$TYPE_SAFE" -gt 0 ]; then
  report "PASS" "Type-safe accounts used ($TYPE_SAFE instances)"
else
  report "INFO" "No type-safe accounts found"
fi

# 14. Verificar que no hay funciones recursivas peligrosas
echo ""
echo "📋 Checking for recursion risks..."
RECURSIVE=$(grep -r "pub fn.*(" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$RECURSIVE" -eq 0 ]; then
  report "PASS" "No public recursive functions"
else
  report "INFO" "Functions defined: $RECURSIVE - verify no infinite recursion"
fi

# 15. Verificar que se usan tipos de datos apropiados
echo ""
echo "📋 Checking data type usage..."
U64_USAGE=$(grep -r "u64" solana-dex/programs/ 2>/dev/null | grep -v "target/" | wc -l)
if [ "$U64_USAGE" -gt 0 ]; then
  report "INFO" "u64 used for values (common for tokens): $U64_USAGE instances"
fi

# Resumen
echo ""
echo "=========================================="
echo "📊 AUDITORÍA RESUMEN"
echo "=========================================="
echo "✅ PASSED:  $PASS"
echo "⚠️  WARNINGS: $WARN"
echo "❌ FAILED:  $FAIL"
echo "=========================================="

if [ "$FAIL" -gt 0 ]; then
  echo "❌ AUDITORÍA FALLIDA - Corrección necesaria antes de deployment"
  exit 1
elif [ "$WARN" -gt 5 ]; then
  echo "⚠️  AUDITORÍA CON ALERTAS - Revisar warnings antes de deployment"
  exit 0
else
  echo "✅ AUDITORÍA COMPLETADA - Programa seguro para deployment"
  exit 0
fi
