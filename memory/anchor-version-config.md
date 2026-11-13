---
name: Anchor Version 0.32.1
description: Updated Anchor framework version from 0.30.1 to 0.32.1 for compatibility
type: project
category: dependency_configuration
keywords:
  - "Anchor 0.32.1"
  - "@coral-xyz/anchor"
  - "version update"
  - "dependency"
  - "migration"
  - "breaking changes"
usage_scenarios:
  - "Actualizar Anchor framework"
  - "Resolver incompatibilidades de versión"
  - "Migrar de 0.30.1 a 0.32.1"
---

## Regla/Facto

El proyecto DEX Solana usa **Anchor version 0.32.1** (actualizado desde 0.30.1).

## Why:

La actualización fue necesaria porque:
1. **Compatibility**: Smart contract compiló con 0.32.1 en Anchor.toml
2. **Features**: Nuevas features y mejoras de seguridad en 0.32.1
3. **Breaking Changes**: 0.30.1 tenía incompatibilidades con el código actual
4. **Consistency**: Frontend y backend deben usar la misma versión

## How to apply:

**En solana-dex/Anchor.toml:**
```toml
[toolchain]
anchor_version = "0.32.1"
solana_version = "1.18.17"

[programs.localnet]
solana_dex = "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf"
```

**En web/package.json:**
```json
{
  "dependencies": {
    "@coral-xyz/anchor": "^0.32.1",
    "@solana/web3.js": "^1.87.0",
    "@solana/wallet-adapter-react": "^0.15.35",
    "@solana/wallet-adapter-base": "^0.9.23"
  }
}
```

**Remove incompatible packages:**
```json
{
  "dependencies": {
    // REMOVED: viem, wagmi (EVM only)
    // "viem": "^2.0.0",
    // "wagmi": "^2.0.0",
    "@coral-xyz/anchor": "^0.32.1"  // ✅ Updated from 0.30.1
  }
}
```

## Migration Steps:

1. **Check Anchor.toml:**
   ```bash
   grep anchor_version solana-dex/Anchor.toml
   # Expected: anchor_version = "0.32.1"
   ```

2. **Update package.json:**
   ```bash
   npm install @coral-xyz/anchor@^0.32.1
   ```

3. **Remove EVM dependencies:**
   ```bash
   npm uninstall viem wagmi
   ```

4. **Verify build:**
   ```bash
   npm run build
   # Expected: Build compiles successfully
   ```

## Breaking Changes (0.30.1 → 0.32.1):

- **Method Signatures:** Algunas APIs cambiaron ligeramente
- **IDL Format:** IDL generation más estricto
- **Wallet Adapter:** Compatibilidad mejorada con wallet adapters v0.15+

## Related Files:
- `solana-dex/Anchor.toml` - Backend Anchor version
- `web/package.json` - Frontend dependencies
- `web/lib/types/solana-dex.ts` - IDL types
