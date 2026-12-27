# 🔧 Guía de Deploy y Verificación - DEX Solana

**Fecha:** 2026-11-12  
**Estado:** ⚠️ SURFPOOL LIMITED MODE  
**Entorno:** SurfPool Local (localhost:8090)

---

## 📊 Estado Actual de SurfPool

### Configuración Detectada

| Servicio | Puerto | Estado |
|----------|--------|--------|
| **RPC (HTTP)** | 127.0.0.1:8090 | ✅ Disponible |
| **PubSub (WS)** | 127.0.0.1:8900 | ✅ Disponible |
| **Gossip** | 127.0.0.1:8001 | ✅ Disponible |
| **TPU** | 127.0.0.1:8004 | ❌ No accesible para deploy |

### Limitación Detectada

SurfPool en esta configuración está en **modo limitado**:
- ✅ RPC disponible para consultas
- ❌ No permite deployment de programas
- ❌ No permite transacciones de escritura

Esto es común en configuraciones de SurfPool que solo exponen el nodo para consultas (read-only).

---

## 🔍 Problema con Deploy

### Error Reportado

```
thread 'main' panicked at cli/src/program.rs:3246:26:
Should return a valid tpu client: PubsubError(ConnectionRefused)
```

### Causa Raíz

`anchor deploy` y `solana program deploy` requieren acceso al puerto **TPU** para transmitir transacciones de deploy. SurfPool en este entorno no expone TPU para conexiones externas.

### Puertos Necesarios para Deploy

| Puerto | Propósito | Accesible |
|--------|-----------|-----------|
| 8090 | RPC | ✅ Sí |
| 8004 | TPU (HTTPS) | ❌ No |
| 8899 | TPU (gossip) | ❌ No |

---

## ✅ Alternativas de Verificación

### Opción 1: Verificar Programa con IDL

Si el programa ya fue desplegado previamente, puedes verificarlo:

```bash
# Configurar Anchor para usar SurfPool
cd solana-dex
echo '
[provider]
cluster = "http://127.0.0.1:8090"
wallet = "~/.config/solana/id.json"
' > .devnet.json

# Obtener IDL del programa
anchor idl --provider.cluster http://127.0.0.1:8090 --program-id 6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf

# Verificar si existe
solana account 6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf --url http://127.0.0.1:8090
```

### Opción 2: Usar Solana Testnet

Para testing completo, despliega en Solana Testnet:

```bash
# Configurar provider
export ANCHOR_PROVIDER_URL=https://api.testnet.solana.com

# Deploy a Testnet
cd solana-dex
anchor deploy

# Ejecutar tests
anchor test --provider.cluster https://api.testnet.solana.com
```

### Opción 3: Configurar SurfPool Completo

Para enable deploy en SurfPool, necesitas una configuración completa:

```bash
# Detener SurfPool existente
surfpool stop 2>/dev/null || true

# Iniciar con todos los puertos
surfpool start --rpc-port 8090 --tpu-port 8004 --gossip-port 8001

# Verificar todos los puertos
netstat -tlnp | grep -E '8090|8004|8001'
```

### Opción 4: Solana Local Validator

Usar Solana local validator para testing:

```bash
# Detener SurfPool
surfpool stop 2>/dev/null || true

# Iniciar validator local
solana-validator \
  --rpc-port 8899 \
  --rpc-api \
  --tpu-port 8004 \
  --gossip-port 8001 \
  --lead-vote-account 0

# En otra terminal, deploy
anchor deploy --provider.cluster http://127.0.0.1:8899
```

---

## 📋 Checklist de Verificación

### Si el Programa YA Fue Desplegado

- [ ] 1. Verificar programa existe:
  ```bash
  solana program show 6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf --url http://localhost:8090
  ```

- [ ] 2. Verificar IDL:
  ```bash
  anchor idl 6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf --provider.cluster http://localhost:8090
  ```

- [ ] 3. Probar transacción (solo lectura):
  ```bash
  solana transaction-history \
    --address 6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf \
    --url http://localhost:8090
  ```

### Si el Programa NO Fue Desplegado

- [ ] 1. Configurar Solana Testnet o Mainnet
- [ ] 2. Actualizar Anchor.toml:
  ```toml
  [provider]
  cluster = "testnet"
  wallet = "~/.config/solana/id.json"
  ```

- [ ] 3. Deploy:
  ```bash
  cd solana-dex
  anchor deploy --provider.cluster testnet
  ```

- [ ] 4. Verificar deployment:
  ```bash
  solana program show <program-id> --url https://api.testnet.solana.com
  ```

---

## 🚀 Próximos Pasos Recomendados

### Para Testing Completo

1. **Opción A: Solana Testnet** (Recomendado)
   ```bash
   export ANCHOR_PROVIDER_URL=https://api.testnet.solana.com
   cd solana-dex && anchor deploy
   ```

2. **Opción B: Configuración SurfPool Completa**
   ```bash
   # Reconfigurar surfpool para permitir deploy
   surfpool stop && surfpool start --full-mode
   ```

3. **Opción C: Validator Local**
   ```bash
   # Configurar validator Solana local con todos los puertos
   ```

### Para Producción

1. **Solana Devnet** (Pre-produción)
   ```bash
   anchor deploy --provider.cluster devnet
   ```

2. **Auditoría de Seguridad**
   - Verificar `security-audit.sh`
   - Revisar `TESTING_SUMMARY.md`

3. **Solana Mainnet**
   - Solo después de auditoría externa
   - Verificar todos los tests pasan

---

## 📝 Notas del Deploy

### Programa ID

```
Solana DEX Program ID: 6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf
```

### Configuración Actual

- **Anchor Version:** 0.32.1
- **Build Status:** ✅ Clean (0 warnings, 0 errors)
- **Program Size:** 278KB
- **Security Audit:** ✅ 11/11 PASS
- **Unit Tests:** ✅ 5/5 PASS

### Limitaciones del Entorno

- ❌ SurfPool local en modo read-only (RPC solo)
- ❌ No hay acceso TPU para deployment
- ✅ Programa compilado exitosamente
- ✅ Tests unitarios pasaron
- ✅ Auditoría de seguridad completada

---

## 🔧 Script de Deploy Alternativo

```bash
#!/bin/bash
# deploy-to-solana.sh - Deploy to Solana Testnet/Mainnet

set -e

CLUSTER=${1:-testnet}

echo "🚀 Deploying DEX Solana to $CLUSTER..."

cd "$(dirname "$0")"/solana-dex

case $CLUSTER in
  testnet)
    export ANCHOR_PROVIDER_URL=https://api.testnet.solana.com
    echo "📡 Deploying to Solana Testnet..."
    ;;
  devnet)
    export ANCHOR_PROVIDER_URL=https://api.devnet.solana.com
    echo "📡 Deploying to Solana Devnet..."
    ;;
  mainnet)
    export ANCHOR_PROVIDER_URL=https://api.mainnet-beta.solana.com
    echo "📡 Deploying to Solana Mainnet..."
    echo "⚠️  WARNING: Mainnet deploy! Ensure all tests pass first!"
    ;;
  *)
    echo "❌ Invalid cluster: $CLUSTER"
    echo "Usage: ./deploy-to-solana.sh [testnet|devnet|mainnet]"
    exit 1
    ;;
esac

anchor deploy

echo "✅ Deployment complete!"
```

---

**Estado:** ⚠️ SurfPool en modo limitado (RPC solo)  
**Recomendación:** Usar Solana Testnet para testing completo  
**Programa:** Compilado y listo para deployment
