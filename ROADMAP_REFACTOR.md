A continuación, presento el **Roadmap Evolutivo Exhaustivo** para la transformación del proyecto `dex-solana`. Este documento está estructurado para servir como guía técnica de implementación, alineada con tu perfil de Research Engineer, tu enfoque en metodologías de PoC/aislamiento y tu stack de observabilidad existente (Grafana/Prometheus).

---

### 🟢 FASE 0: Fundación, Migración y Setup del Entorno Aislado
**Objetivo:** Erradicar la deuda técnica de EVM y establecer un entorno de desarrollo Rust/Anchor reproducible y aislado, listo para pruebas deterministas.

#### Tópicos Detallados:
1. **Limpieza y Reestructuración del Repositorio:**
   - Eliminación de directorios `dex/` (Solidity), `foundry.toml`, y dependencias de Node.js de EVM (`viem`, `wagmi`, `ethers`).
   - Creación de una estructura de monorepo o workspace claro:
     ```text
     ├── programs/dex_core/       # Programa Anchor (Rust)
     ├── app/                     # Frontend Next.js 16
     ├── scripts/                 # Scripts de despliegue, seeding y testing en TS/Rust
     ├── .github/workflows/       # CI/CD (Build, Test, Verify)
     ```
2. **Inicialización del Framework Anchor:**
   - Configuración de `Anchor.toml` apuntando a `cluster = "localnet"`.
   - Definición de dependencias en `Cargo.toml`: `anchor-lang`, `anchor-spl`, `solana-program`.
3. **Migración del Frontend Web3:**
   - Implementación de `@solana/wallet-adapter-react` y `@solana/wallet-adapter-wallets` (Phantom, Solflare).
   - Sustitución de la lógica de lectura/escritura por `@solana/kit` (el nuevo stack modular y ligero de Solana, reemplazo de `@solana/web3.js`).

#### Tecnologías:
- **Rust** (Edición 2021), **Anchor Framework** (v0.30+).
- **TypeScript**, **Next.js 16**, **@solana/kit**, **@solana/wallet-adapter**.

#### Referencias de Implementación:
- [Anchor Book: Getting Started](https://www.anchor-lang.com/docs/getting-started)
- [Solana Developers: Setup Local Environment](https://solana.com/developers/guides/getstarted/setup-local-development)
- [Solana Wallet Adapter GitHub](https://github.com/solana-labs/wallet-adapter)

#### Criterios de Aceptación (DoD):
- [ ] `anchor build` y `anchor test` se ejecutan en 0 segundos de errores 
- [ ] El frontend levanta en `localhost:3000` y conecta exitosamente con una wallet Phantom, mostrando la clave pública y el saldo en SOL.
- [ ] El repositorio tiene un `README.md` que documenta exclusivamente el stack Solana y los comandos para levantar el entorno aislado.

---

### 🟡 FASE 1: Núcleo AMM de Producto Constante (CPMM) - PoC Segura
**Objetivo:** Implementar la lógica matemática y de estado fundamental de un AMM ($x \cdot y = k$), aprovechando las garantías de seguridad del runtime de Solana y las PDAs (Program Derived Addresses).

#### Tópicos Detallados:
1. **Inicialización del Pool (Initialize):**
   - Creación de una cuenta de estado del Pool como PDA (semilla: `b"pool" + mint_A + mint_B`).
   - Creación de dos cuentas de depósito (Token Accounts) asociadas a esta PDA para Token A y Token B, gestionadas por el programa.
2. **Provisión de Liquidez (Add Liquidity):**
   - El usuario transfiere Token A y B a las cuentas del pool mediante **CPI (Cross-Program Invocation)** al programa `spl-token`.
   - El programa calcula la cantidad de Tokens LP a emitir: $LP = \sqrt{AmountA \cdot AmountB}$ (para la primera provisión) o proporcional a las reservas existentes.
   - El programa emite (CPI `mint_to`) los Tokens LP a la cuenta del usuario.
3. **Retiro de Liquidez (Remove Liquidity):**
   - El usuario transfiere Tokens LP a una cuenta del programa para ser quemados (CPI `burn`).
   - El programa calcula la proporción de Token A y B correspondiente y los transfiere (CPI `transfer`) de vuelta al usuario.
4. **Intercambio (Swap):**
   - Cálculo de `amount_out` usando la fórmula $x \cdot y = k$, restando una fee (ej. 0.3%).
   - Validación estricta de `minimum_amount_out` (protección contra slippage).
   - **Patrón de Seguridad:** Aplicar estrictamente *Checks-Effects-Interactions*. Validar cuentas -> Actualizar reservas en la cuenta PDA -> Ejecutar CPIs de transferencia.

#### Tecnologías:
- **Rust:** `anchor-lang`, `anchor-spl` (módulo `token`).
- **Matemáticas:** Aritmética de enteros de 64/128 bits (`u64`, `u128`) para evitar overflows. *Prohibido el uso de floats*.

#### Referencias de Implementación:
- [Uniswap V2 Whitepaper](https://uniswap.org/whitepaper.pdf) (Para la lógica matemática base).
- [Anchor CPI Documentation](https://www.anchor-lang.com/docs/cross-program-invocations)
- [Raydium CPMM Program (Open Source)](https://github.com/raydium-io/raydium-cpmm) (Referencia de arquitectura de cuentas).

#### Criterios de Aceptación (DoD):
- [ ] Tests unitarios en Rust (`#[test]`) cubriendo: inicialización, primer depósito, depósito con proporción incorrecta (debe hacer `panic!` o revertir), swap exitoso y retiro total.
- [ ] Test de integración en `solana-test-validator` que simule el flujo completo de extremo a extremo.
- [ ] El frontend permite ejecutar las 4 acciones y actualiza la UI tras la confirmación de la firma.

---

### 🟠 FASE 2: Estándares Modernos (Token-2022) y Resiliencia Operativa
**Objetivo:** Evolucionar el DEX para que sea compatible con el ecosistema real de Solana, manejando complejidades como fees de transferencia y protegiendo al usuario final.

#### Tópicos Detallados:
1. **Soporte Nativo para Token-2022 (Token Extensions):**
   - Migrar las dependencias de `anchor-spl::token` a `anchor-spl::token_2022`.
   - **Manejo de "Fee-on-Transfer":** Si un token cobra una fee por transferencia, el monto que llega al pool es menor al enviado. *Solución:* Leer el balance de la cuenta del pool *antes* y *después* de la CPI de transferencia, y usar la diferencia (`balance_after - balance_before`) como el `amount_in` real para el cálculo de $x \cdot y = k$.
2. **Gestión y Acumulación de Fees del Protocolo:**
   - Las fees no se añaden directamente a las reservas de liquidez (para no diluir a los LPs). Se acumulan en una cuenta PDA separada (`fee_vault`).
   - Implementación de una instrucción `claim_fees` restringida por una autoridad de administración (PDA de autoridad).
3. **Simulación de Transacciones en Frontend:**
   - Antes de pedir la firma, el frontend debe usar `connection.simulateTransaction` con el payload de la instrucción de swap.
   - Parsear los logs de simulación para mostrar al usuario el `amount_out` exacto, la fee y el **Price Impact** (Impacto en el precio).
4. **Manejo de Rent-Exempt:**
   - Asegurar que todas las instrucciones que crean nuevas cuentas (ej. cuentas de depósito de tokens) calculen y transfieran los `lamports` exactos requeridos por `Rent::minimum_balance`.

#### Tecnologías:
- **Rust:** `anchor-spl::token_2022`, `solana-program::sysvar::rent`.
- **Frontend:** `@solana/kit` (método `simulateTransaction`), `@solana/spl-token` (para parsear extensiones).

#### Referencias de Implementación:
- [Solana Token Extensions Documentation](https://solana.com/docs/core/token-extensions)
- [Orca Whirlpools: Handling Transfer Fees](https://github.com/orca-so/whirlpools) (Buscar lógica de `get_fee_amount`).

#### Criterios de Aceptación (DoD):
- [ ] Test de integración exitoso donde el Token de entrada tiene una fee de transferencia del 5%, y el AMM calcula correctamente la liquidez basada en el monto *neto* recibido.
- [ ] El frontend bloquea la transacción y muestra una alerta si el Price Impact simulado supera un umbral configurable (ej. 5%).
- [ ] Instrucción `claim_fees` probada, verificando que una cuenta no autorizada recibe un error de seguridad (`ConstraintOwner` o similar).

---

### 🔴 FASE 3: Arquitectura Avanzada (CLMM - Liquidez Concentrada)
**Objetivo:** Migrar del modelo CPMM (ineficiente en capital) al estándar de la industria: Concentrated Liquidity Market Maker (CLMM), similar a Uniswap V3, Orca Whirlpools o Raydium CLMM.

#### Tópicos Detallados:
1. **Matemática de Ticks y Precios Cuadráticos:**
   - Reemplazar la fórmula $x \cdot y = k$ por la gestión de liquidez ($L$) en rangos de precio.
   - El precio se representa como `sqrt_price_x64` (raíz cuadrada del precio en formato Q64.64 fixed-point).
   - Implementación de la estructura de datos de "Ticks" para almacenar la liquidez neta en cada punto de precio.
2. **Gestión de Posiciones de Liquidez:**
   - Cuando un usuario añade liquidez en un rango `[tick_lower, tick_upper]`, el programa calcula la cantidad de Token A y B necesaria basada en el precio actual.
   - **Tokenización de la Posición:** Emitir un NFT (usando Metaplex Core o Token-2022 con extensión de metadatos) que represente esta posición única, permitiendo su visualización y gestión en el frontend.
3. **Optimización de Compute Units (CU):**
   - Refactorización del código Rust para minimizar el consumo de CU.
   - Uso de deserialización `zero-copy` (`AccountLoader` en Anchor) para cuentas de estado grandes (como el array de Ticks), evitando copiar datos innecesarios a la memoria del heap.

#### Tecnologías:
- **Rust:** `spl-math` (o implementación propia de fixed-point math), `anchor-lang` (AccountLoader).
- **NFT/Metadata:** `mpl-core` (Metaplex Core, más eficiente en CU que el estándar antiguo).

#### Referencias de Implementación:
- [Uniswap V3 Whitepaper](https://uniswap.org/whitepaper-v3.pdf) (Secciones 4.1 y 4.2 para matemática de ticks).
- [Orca Whirlpools Program Source Code](https://github.com/orca-so/whirlpools/tree/main/programs/whirlpool) (La mejor referencia de CLMM en Rust/Anchor).
- [Solana Program Optimization Guide](https://solana.com/docs/core/programs#optimizing-compute-budget)

#### Criterios de Aceptación (DoD):
- [ ] El programa permite crear un pool definiendo un `sqrt_price` inicial y un `tick_spacing`.
- [ ] Un LP puede añadir liquidez en un rango estrecho y el cálculo de tokens requeridos es matemáticamente preciso (validado contra un script de Python/JS de referencia).
- [ ] El consumo de Compute Units por instrucción de swap está optimizado y no excede los 200,000 CU en escenarios de saltos de tick moderados.

---

### 🟣 FASE 4: Auditoría, DevOps y Observabilidad (Tu Especialidad)
**Objetivo:**  la reproducibilidad del despliegue y la monitorización en tiempo real del sistema, utilizando tu infraestructura de laboratorio existente.

#### Tópicos Detallados:
1. **Fuzzing de Invariantes con Trident:**
   - Implementar pruebas de fuzzing utilizando [Trident](https://github.com/LimeChain/trident) (framework de fuzzing para Anchor).
   - Definir invariantes críticas: 
     - *Invariante 1:* El valor total de los tokens en las cuentas del pool siempre debe ser $\ge$ al valor respaldado por los tokens LP en circulación.
     - *Invariante 2:* El programa nunca debe entrar en pánico (`panic!`) ante entradas malformadas o extremas, solo revertir con un error personalizado.
2. **Builds Reproducibles y Verificación On-Chain:**
   - Configurar un pipeline de GitHub Actions que, en cada push a `main`, ejecute `solana-verify build`.
   - Esto genera un hash criptográfico del binario compilado. Al desplegar en Devnet/Mainnet, cualquiera puede ejecutar `solana-verify verify-from-repo` para demostrar que el código en GitHub coincide exactamente con el programa en la blockchain (eliminación de riesgo de "backdoors" en el deploy).
3. **Indexación y Observabilidad (Integración con tu Lab):**
   - Desplegar un servicio de indexación ligero. Opción A: **Helius Webhooks** (configurados para escuchar eventos del programa). Opción B: Un **Geyser Plugin** personalizado en Rust que lea las actualizaciones de cuentas del programa.
   - Este indexer transforma los datos on-chain (swaps, add_liquidity) en métricas y las envía a tu stack local existente: **Prometheus** (métricas), **Loki** (logs de transacciones) y **Grafana** (dashboards).
4. **Documentación de Auditoría (`SECURITY.md`):**
   - Redactar un documento que detalle: invariantes del sistema, resultados del fuzzing, suposiciones de seguridad (ej. "se asume que el programa de SPL Token no es malicioso") y guía de respuesta a incidentes.

#### Tecnologías:
- **Seguridad:** [Trident](https://github.com/LimeChain/trident) (Fuzzing), [solana-verify](https://github.com/solana-program/verify).
- **DevOps:** GitHub Actions
- **Observabilidad:** Helius (Webhooks) o Geyser Plugin, Prometheus, Grafana, Loki (reutilizando tu stack de 2 GPUs y LXC).

#### Referencias de Implementación:
- [OtterSec Trident Documentation](https://github.com/LimeChain/trident)
- [Solana Foundation: Reproducible Builds](https://github.com/solana-program/verify)
- [Solana Geyser Plugin Documentation](https://solana.com/docs/core/geyser)

#### Criterios de Aceptación (DoD):
- [ ] Pipeline de CI/CD ejecuta exitosamente `anchor test`, `trident fuzz` (mínimo 10,000 ejecuciones sin encontrar violaciones de invariantes) y `solana-verify build`.
- [ ] Dashboard de Grafana operativo mostrando en tiempo real: TVL (Total Value Locked), Volumen de Swap 24h, Fees generadas y tasa de éxito de transacciones, alimentado por datos de Devnet.
- [ ] El programa se despliega en Devnet con un ID de programa verificado y reproducible, con el enlace de verificación en el README.


---

# 🏗️ Arquitectura Agnóstica KYC/AML en Cosmos SDK

A continuación presento el diseño de un sistema KYC/AML en Cosmos que es **completamente agnóstico** al sistema consumidor, permitiendo integración con Solana, Ethereum, EVMs, sistemas off-chain, o cualquier otra cadena mediante una arquitectura de **plugins/connectors** desacoplados.

---

## 🎯 Principios de Diseño

| Principio | Descripción |
| :--- | :--- |
| **Separación de Responsabilidades** | El módulo KYC no conoce los detalles de implementación de los consumidores. Solo emite eventos y provee queries. |
| **Extensibilidad vía Interfaces** | Nuevos consumidores se integran implementando una interfaz estándar, sin modificar el core. |
| **Event-Driven Architecture** | Los cambios de estado KYC emiten eventos que cualquier sistema puede consumir vía webhooks, relayers, o indexers. |
| **Estándares Abiertos** | Uso de W3C DID y Verifiable Credentials (VC) para interoperabilidad máxima. |
| **Multi-Transport** | Soporte nativo para IBC, Wormhole, Axelar, LayerZero, y webhooks HTTP. |

---

## 📐 Arquitectura de Alto Nivel

```
┌─────────────────────────────────────────────────────────────────┐
│                    COSMOS SDK KYC MODULE                         │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  x/identity (Core)                                        │  │
│  │  - DID Management                                         │  │
│  │  - Verifiable Credentials (VC)                            │  │
│  │  - Attestation Registry                                   │  │
│  └──────────────────────────────────────────────────────────┘  │
│                              │                                   │
│                              ▼                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  x/kyc-issuer                                             │  │
│  │  - Issuer Management                                      │  │
│  │  - Credential Signing                                     │  │
│  │  - Revocation Lists                                       │  │
│  └──────────────────────────────────────────────────────────┘  │
│                              │                                   │
│                              ▼                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  x/kyc-dispatcher (NEW - Agnostic Layer)                 │  │
│  │  - Event Bus                                              │  │
│  │  - Connector Registry                                     │  │
│  │  - Transport Abstraction                                  │  │
│  └──────────────────────────────────────────────────────────┘  │
│                              │                                   │
│              ┌───────────────┼───────────────┐                  │
│              ▼               ▼               ▼                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐         │
│  │ IBC Connector│  │Wormhole Conn │  │Webhook Conn  │         │
│  │ (Cosmos→Sol) │  │(Cosmos→EVM)  │  │(Off-chain)   │         │
│  └──────────────┘  └──────────────┘  └──────────────┘         │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔧 Módulo 1: `x/identity` (Core de Identidad)

**Objetivo:** Gestionar DIDs y Verifiable Credentials de forma estándar y agnóstica.

### Estructuras de Datos

```protobuf
// proto/identity/v1/identity.proto

syntax = "proto3";
package identity.v1;

import "google/protobuf/timestamp.proto";

// DID Document siguiendo W3C DID Core
message DIDDocument {
  string id = 1;                    // did:cosmos:xyz123...
  repeated string controller = 2;   // DIDs que controlan este DID
  repeated VerificationMethod verification_method = 3;
  repeated string authentication = 4;
  repeated string assertion_method = 5;
  google.protobuf.Timestamp created = 6;
  google.protobuf.Timestamp updated = 7;
}

message VerificationMethod {
  string id = 1;
  string type = 2;                  // Ed25519VerificationKey2020, etc.
  string controller = 3;
  bytes public_key_multibase = 4;   // Clave pública en formato multibase
}

// Verifiable Credential siguiendo W3C VC Data Model
message VerifiableCredential {
  string id = 1;                    // UUID del credential
  repeated string type = 2;         // ["VerifiableCredential", "KYCCredential"]
  string issuer = 3;                // DID del emisor
  google.protobuf.Timestamp issuance_date = 4;
  google.protobuf.Timestamp expiration_date = 5;
  CredentialSubject credential_subject = 6;
  bytes proof = 7;                  // Firma JSON-LD o JWT
  CredentialStatus credential_status = 8;
}

message CredentialSubject {
  string id = 1;                    // DID del sujeto
  map<string, string> claims = 2;   // Claims KYC (nivel, jurisdicción, etc.)
}

message CredentialStatus {
  string id = 1;                    // URL o referencia al status list
  string type = 2;                  // StatusList2021Entry, etc.
}
```

### Keeper Interface (Agnóstica)

```go
// x/identity/keeper/keeper.go

type Keeper interface {
    // DID Management
    SetDID(ctx sdk.Context, did string, doc DIDDocument) error
    GetDID(ctx sdk.Context, did string) (DIDDocument, bool)
    DeleteDID(ctx sdk.Context, did string) error
    
    // Credential Management
    IssueCredential(ctx sdk.Context, vc VerifiableCredential) error
    GetCredential(ctx sdk.Context, credentialID string) (VerifiableCredential, bool)
    RevokeCredential(ctx sdk.Context, credentialID string, reason string) error
    
    // Query Interface (Agnóstica)
    VerifyCredential(ctx sdk.Context, credentialID string) (bool, error)
    GetCredentialsBySubject(ctx sdk.Context, subjectDID string) ([]VerifiableCredential, error)
    
    // Event Emission (Agnóstica)
    EmitCredentialIssued(ctx sdk.Context, vc VerifiableCredential)
    EmitCredentialRevoked(ctx sdk.Context, credentialID string, reason string)
}
```

**Clave de Agnosticidad:** El keeper NO conoce Solana, Ethereum, ni ningún sistema externo. Solo gestiona DIDs y VCs siguiendo estándares W3C.

---

## 🔧 Módulo 2: `x/kyc-issuer` (Emisor de Credenciales)

**Objetivo:** Gestionar emisores autorizados y firmar credenciales KYC.

### Estructuras de Datos

```protobuf
// proto/kyc-issuer/v1/issuer.proto

syntax = "proto3";
package kyc_issuer.v1;

message KYCIssuer {
  string did = 1;                   // DID del emisor
  string name = 2;                  // Nombre legible
  repeated string jurisdictions = 3;// Jurisdicciones autorizadas (ISO-3166)
  repeated KYCLevel levels = 4;     // Niveles que puede emitir
  bool is_active = 5;
  bytes public_key = 6;             // Clave pública para verificación
}

enum KYCLevel {
  KYC_LEVEL_NONE = 0;
  KYC_LEVEL_BASIC = 1;          // Email + Phone
  KYC_LEVEL_ENHANCED = 2;       // ID Document + Selfie
  KYC_LEVEL_INSTITUTIONAL = 3;  // Corporate docs
}

message KYCCredentialRequest {
  string subject_did = 1;
  KYCLevel requested_level = 2;
  string jurisdiction = 3;
  map<string, string> evidence = 4;  // Hashes de documentos (no PII)
}
```

### Lógica de Emisión

```go
// x/kyc-issuer/keeper/msg_server.go

func (k msgServer) IssueKYCCredential(goCtx context.Context, msg *types.MsgIssueKYCCredential) (*types.MsgIssueKYCCredentialResponse, error) {
    ctx := sdk.UnwrapSDKContext(goCtx)
    
    // 1. Validar que el emisor está autorizado
    issuer, found := k.GetIssuer(ctx, msg.IssuerDID)
    if !found || !issuer.IsActive {
        return nil, errorsmod.Wrap(types.ErrUnauthorizedIssuer, "issuer not found or inactive")
    }
    
    // 2. Validar jurisdicción y nivel
    if !slices.Contains(issuer.Jurisdictions, msg.Jurisdiction) {
        return nil, errorsmod.Wrap(types.ErrJurisdictionNotSupported, msg.Jurisdiction)
    }
    
    // 3. Crear Verifiable Credential
    vc := types.VerifiableCredential{
        Id: uuid.New().String(),
        Type: []string{"VerifiableCredential", "KYCCredential"},
        Issuer: msg.IssuerDID,
        IssuanceDate: timestamppb.New(ctx.BlockTime()),
        ExpirationDate: timestamppb.New(ctx.BlockTime().Add(365 * 24 * time.Hour)),
        CredentialSubject: &types.CredentialSubject{
            Id: msg.SubjectDID,
            Claims: map[string]string{
                "kyc_level": msg.RequestedLevel.String(),
                "jurisdiction": msg.Jurisdiction,
            },
        },
    }
    
    // 4. Firmar credential con clave del emisor
    proof, err := k.SignCredential(ctx, vc, issuer.DID)
    if err != nil {
        return nil, err
    }
    vc.Proof = proof
    
    // 5. Almacenar en x/identity
    if err := k.identityKeeper.IssueCredential(ctx, vc); err != nil {
        return nil, err
    }
    
    // 6. Emitir evento (Agnóstico - cualquier connector puede escuchar)
    k.identityKeeper.EmitCredentialIssued(ctx, vc)
    
    return &types.MsgIssueKYCCredentialResponse{
        CredentialId: vc.Id,
    }, nil
}
```

---

## 🔧 Módulo 3: `x/kyc-dispatcher` (Capa Agnóstica - NEW)

**Objetivo:** Este es el **corazón de la agnosticidad**. Gestiona un registro de connectors y enruta eventos KYC a múltiples destinos simultáneamente.

### Estructuras de Datos

```protobuf
// proto/kyc-dispatcher/v1/dispatcher.proto

syntax = "proto3";
package kyc_dispatcher.v1;

// Connector es una abstracción de cualquier sistema consumidor
message Connector {
  string id = 1;                    // UUID del connector
  string name = 2;                  // "solana-mainnet", "ethereum-bridge", "offchain-api"
  ConnectorType type = 3;
  ConnectorConfig config = 4;
  bool is_active = 5;
  repeated string subscribed_events = 6;  // ["credential_issued", "credential_revoked"]
  google.protobuf.Timestamp last_sync = 7;
}

enum ConnectorType {
  CONNECTOR_TYPE_UNSPECIFIED = 0;
  CONNECTOR_TYPE_IBC = 1;             // Cosmos IBC
  CONNECTOR_TYPE_WORMHOLE = 2;        // Wormhole bridge
  CONNECTOR_TYPE_AXELAR = 3;          // Axelar GMP
  CONNECTOR_TYPE_LAYERZERO = 4;       // LayerZero
  CONNECTOR_TYPE_WEBHOOK = 5;         // HTTP webhook
  CONNECTOR_TYPE_CUSTOM = 6;          // Plugin personalizado
}

message ConnectorConfig {
  oneof config {
    IBCConfig ibc = 1;
    WormholeConfig wormhole = 2;
    AxelarConfig axelar = 3;
    LayerZeroConfig layerzero = 4;
    WebhookConfig webhook = 5;
  }
}

message IBCConfig {
  string port_id = 1;
  string channel_id = 2;
  string counterparty_chain = 3;      // "solana", "osmosis", etc.
  uint64 timeout_height = 4;
  uint64 timeout_timestamp = 5;
}

message WormholeConfig {
  uint16 emitter_chain_id = 1;        // Chain ID de Cosmos en Wormhole
  uint16 target_chain_id = 2;         // Chain ID de Solana/Ethereum en Wormhole
  bytes target_contract = 3;          // Dirección del contrato destino
}

message WebhookConfig {
  string url = 1;
  map<string, string> headers = 2;
  string secret = 3;                  // Para firma HMAC
  uint32 retry_attempts = 4;
}
```

### Keeper Interface (Agnóstica)

```go
// x/kyc-dispatcher/keeper/keeper.go

type Keeper interface {
    // Connector Management
    RegisterConnector(ctx sdk.Context, connector types.Connector) error
    UpdateConnector(ctx sdk.Context, connectorID string, updates types.Connector) error
    DeactivateConnector(ctx sdk.Context, connectorID string) error
    GetConnector(ctx sdk.Context, connectorID string) (types.Connector, bool)
    ListConnectors(ctx sdk.Context) []types.Connector
    
    // Event Dispatching (Agnóstico)
    DispatchCredentialIssued(ctx sdk.Context, vc types.VerifiableCredential) error
    DispatchCredentialRevoked(ctx sdk.Context, credentialID string, reason string) error
    
    // Manual Sync (Para recovery o inicialización)
    SyncConnector(ctx sdk.Context, connectorID string, fromHeight uint64) error
}

// ConnectorPlugin es la interfaz que deben implementar todos los connectors
type ConnectorPlugin interface {
    // Type devuelve el tipo de connector
    Type() types.ConnectorType
    
    // SendCredential envía un credential al sistema destino
    SendCredential(ctx sdk.Context, config types.ConnectorConfig, vc types.VerifiableCredential) error
    
    // SendRevocation envía una revocación al sistema destino
    SendRevocation(ctx sdk.Context, config types.ConnectorConfig, credentialID string, reason string) error
    
    // ValidateConfig valida la configuración del connector
    ValidateConfig(config types.ConnectorConfig) error
    
    // HealthCheck verifica que el connector está operativo
    HealthCheck(ctx sdk.Context, config types.ConnectorConfig) error
}
```

### Implementación del Dispatcher

```go
// x/kyc-dispatcher/keeper/dispatcher.go

func (k Keeper) DispatchCredentialIssued(ctx sdk.Context, vc types.VerifiableCredential) error {
    // 1. Obtener todos los connectors activos suscritos a "credential_issued"
    connectors := k.GetActiveConnectorsByEvent(ctx, "credential_issued")
    
    var errs []error
    
    // 2. Dispatch a cada connector (paralelo con goroutines)
    var wg sync.WaitGroup
    errChan := make(chan error, len(connectors))
    
    for _, connector := range connectors {
        wg.Add(1)
        go func(conn types.Connector) {
            defer wg.Done()
            
            // Obtener plugin registrado
            plugin, found := k.GetPlugin(conn.Type)
            if !found {
                errChan <- errorsmod.Wrapf(types.ErrPluginNotFound, "type: %s", conn.Type)
                return
            }
            
            // Enviar credential
            if err := plugin.SendCredential(ctx, conn.Config, vc); err != nil {
                errChan <- errorsmod.Wrapf(err, "connector: %s", conn.Id)
                
                // Marcar connector como unhealthy
                k.MarkConnectorUnhealthy(ctx, conn.Id, err.Error())
                return
            }
            
            // Actualizar last_sync
            k.UpdateLastSync(ctx, conn.Id, ctx.BlockTime())
            
        }(connector)
    }
    
    wg.Wait()
    close(errChan)
    
    // 3. Collect errors (no fallar toda la transacción si un connector falla)
    for err := range errChan {
        errs = append(errs, err)
        ctx.Logger().Error("Connector dispatch failed", "error", err)
    }
    
    // 4. Emitir evento de auditoría (siempre, incluso si algunos connectors fallaron)
    ctx.EventManager().EmitEvent(
        sdk.NewEvent(
            types.EventTypeDispatch,
            sdk.NewAttribute(types.AttributeKeyCredentialID, vc.Id),
            sdk.NewAttribute(types.AttributeKeyConnectorsCount, strconv.Itoa(len(connectors))),
            sdk.NewAttribute(types.AttributeKeyFailures, strconv.Itoa(len(errs))),
        ),
    )
    
    // 5. Si TODOS los connectors fallaron, retornar error
    if len(errs) == len(connectors) && len(connectors) > 0 {
        return errorsmod.Wrap(types.ErrAllConnectorsFailed, "all connectors failed to dispatch")
    }
    
    return nil
}
```

### Registro de Plugins

```go
// x/kyc-dispatcher/keeper/plugins.go

// PluginRegistry mantiene un mapa de plugins registrados
type PluginRegistry map[types.ConnectorType]ConnectorPlugin

func (k Keeper) RegisterPlugin(plugin ConnectorPlugin) {
    k.plugins[plugin.Type()] = plugin
}

// Inicialización de plugins (en app.go)
func RegisterKYCDispatcherPlugins(k kycdispatcher.Keeper) {
    k.RegisterPlugin(ibc.NewIBCPlugin(k.ibcKeeper))
    k.RegisterPlugin(wormhole.NewWormholePlugin(k.wormholeKeeper))
    k.RegisterPlugin(axelar.NewAxelarPlugin(k.axelarKeeper))
    k.RegisterPlugin(webhook.NewWebhookPlugin())
}
```

---

## 🔌 Implementación de Connectors (Plugins)

### Connector 1: IBC (Para chains Cosmos nativas)

```go
// x/kyc-dispatcher/plugins/ibc/plugin.go

type IBCPlugin struct {
    ibcKeeper ibckeeper.Keeper
}

func (p IBCPlugin) Type() types.ConnectorType {
    return types.CONNECTOR_TYPE_IBC
}

func (p IBCPlugin) SendCredential(ctx sdk.Context, config types.ConnectorConfig, vc types.VerifiableCredential) error {
    ibcConfig := config.GetIbc()
    
    // Empaquetar credential en formato IBC
    packetData := types.IBCPacketData{
        Credential: &vc,
        Action:     types.IBC_ACTION_CREDENTIAL_ISSUED,
    }
    
    // Enviar vía IBC
    sequence, err := p.ibcKeeper.SendPacket(
        ctx,
        ibcConfig.PortId,
        ibcConfig.ChannelId,
        clienttypes.NewHeight(0, ibcConfig.TimeoutHeight),
        ibcConfig.TimeoutTimestamp,
        packetData.GetBytes(),
    )
    
    if err != nil {
        return errorsmod.Wrap(err, "failed to send IBC packet")
    }
    
    ctx.Logger().Info("IBC credential sent", "sequence", sequence, "channel", ibcConfig.ChannelId)
    return nil
}

func (p IBCPlugin) SendRevocation(ctx sdk.Context, config types.ConnectorConfig, credentialID string, reason string) error {
    ibcConfig := config.GetIbc()
    
    packetData := types.IBCPacketData{
        CredentialId: credentialID,
        Reason:       reason,
        Action:       types.IBC_ACTION_CREDENTIAL_REVOKED,
    }
    
    _, err := p.ibcKeeper.SendPacket(
        ctx,
        ibcConfig.PortId,
        ibcConfig.ChannelId,
        clienttypes.NewHeight(0, ibcConfig.TimeoutHeight),
        ibcConfig.TimeoutTimestamp,
        packetData.GetBytes(),
    )
    
    return err
}

func (p IBCPlugin) ValidateConfig(config types.ConnectorConfig) error {
    ibcConfig := config.GetIbc()
    if ibcConfig == nil {
        return errorsmod.Wrap(types.ErrInvalidConfig, "IBC config is nil")
    }
    if ibcConfig.PortId == "" || ibcConfig.ChannelId == "" {
        return errorsmod.Wrap(types.ErrInvalidConfig, "port_id and channel_id are required")
    }
    return nil
}

func (p IBCPlugin) HealthCheck(ctx sdk.Context, config types.ConnectorConfig) error {
    // Verificar que el channel está abierto
    ibcConfig := config.GetIbc()
    channel, found := p.ibcKeeper.GetChannel(ctx, ibcConfig.PortId, ibcConfig.ChannelId)
    if !found {
        return errorsmod.Wrap(types.ErrChannelNotFound, ibcConfig.ChannelId)
    }
    if channel.State != channeltypes.OPEN {
        return errorsmod.Wrap(types.ErrChannelNotOpen, channel.State.String())
    }
    return nil
}
```

### Connector 2: Wormhole (Para Solana, Ethereum, EVMs)

```go
// x/kyc-dispatcher/plugins/wormhole/plugin.go

type WormholePlugin struct {
    wormholeKeeper wormholekeeper.Keeper
}

func (p WormholePlugin) Type() types.ConnectorType {
    return types.CONNECTOR_TYPE_WORMHOLE
}

func (p WormholePlugin) SendCredential(ctx sdk.Context, config types.ConnectorConfig, vc types.VerifiableCredential) error {
    whConfig := config.GetWormhole()
    
    // Serializar credential a bytes
    credentialBytes, err := vc.Marshal()
    if err != nil {
        return errorsmod.Wrap(err, "failed to marshal credential")
    }
    
    // Crear payload Wormhole
    payload := types.WormholePayload{
        Action:     types.WORMHOLE_ACTION_CREDENTIAL_ISSUED,
        Credential: credentialBytes,
    }
    
    // Enviar vía Wormhole (genera VAA)
    sequence, err := p.wormholeKeeper.PublishMessage(
        ctx,
        whConfig.EmitterChainId,
        whConfig.TargetChainId,
        whConfig.TargetContract,
        payload.GetBytes(),
        0, // nonce
    )
    
    if err != nil {
        return errorsmod.Wrap(err, "failed to publish Wormhole message")
    }
    
    ctx.Logger().Info("Wormhole credential sent", "sequence", sequence, "target_chain", whConfig.TargetChainId)
    return nil
}

func (p WormholePlugin) SendRevocation(ctx sdk.Context, config types.ConnectorConfig, credentialID string, reason string) error {
    whConfig := config.GetWormhole()
    
    payload := types.WormholePayload{
        Action:       types.WORMHOLE_ACTION_CREDENTIAL_REVOKED,
        CredentialId: credentialID,
        Reason:       reason,
    }
    
    _, err := p.wormholeKeeper.PublishMessage(
        ctx,
        whConfig.EmitterChainId,
        whConfig.TargetChainId,
        whConfig.TargetContract,
        payload.GetBytes(),
        0,
    )
    
    return err
}

func (p WormholePlugin) ValidateConfig(config types.ConnectorConfig) error {
    whConfig := config.GetWormhole()
    if whConfig == nil {
        return errorsmod.Wrap(types.ErrInvalidConfig, "Wormhole config is nil")
    }
    if whConfig.TargetChainId == 0 {
        return errorsmod.Wrap(types.ErrInvalidConfig, "target_chain_id is required")
    }
    return nil
}

func (p WormholePlugin) HealthCheck(ctx sdk.Context, config types.ConnectorConfig) error {
    // Verificar que Wormhole está operativo
    whConfig := config.GetWormhole()
    guardianSet, found := p.wormholeKeeper.GetCurrentGuardianSet(ctx)
    if !found {
        return errorsmod.Wrap(types.ErrWormholeNotInitialized, "guardian set not found")
    }
    if len(guardianSet.Keys) == 0 {
        return errorsmod.Wrap(types.ErrWormholeNotInitialized, "no guardians")
    }
    return nil
}
```

### Connector 3: Webhook (Para sistemas off-chain)

```go
// x/kyc-dispatcher/plugins/webhook/plugin.go

type WebhookPlugin struct {
    httpClient *http.Client
}

func (p WebhookPlugin) Type() types.ConnectorType {
    return types.CONNECTOR_TYPE_WEBHOOK
}

func (p WebhookPlugin) SendCredential(ctx sdk.Context, config types.ConnectorConfig, vc types.VerifiableCredential) error {
    webhookConfig := config.GetWebhook()
    
    // Crear payload
    payload := map[string]interface{}{
        "event":      "credential_issued",
        "credential": vc,
        "timestamp":  ctx.BlockTime().Unix(),
    }
    
    payloadBytes, err := json.Marshal(payload)
    if err != nil {
        return errorsmod.Wrap(err, "failed to marshal payload")
    }
    
    // Firmar payload con HMAC
    signature := hmacSHA256(payloadBytes, webhookConfig.Secret)
    
    // Enviar HTTP POST con retry
    req, err := http.NewRequest("POST", webhookConfig.Url, bytes.NewReader(payloadBytes))
    if err != nil {
        return errorsmod.Wrap(err, "failed to create request")
    }
    
    req.Header.Set("Content-Type", "application/json")
    req.Header.Set("X-Signature-256", signature)
    for k, v := range webhookConfig.Headers {
        req.Header.Set(k, v)
    }
    
    // Retry logic
    var resp *http.Response
    for i := 0; i < int(webhookConfig.RetryAttempts); i++ {
        resp, err = p.httpClient.Do(req)
        if err == nil && resp.StatusCode >= 200 && resp.StatusCode < 300 {
            break
        }
        time.Sleep(time.Duration(i+1) * time.Second) // Exponential backoff
    }
    
    if err != nil {
        return errorsmod.Wrap(err, "webhook request failed after retries")
    }
    defer resp.Body.Close()
    
    if resp.StatusCode < 200 || resp.StatusCode >= 300 {
        return errorsmod.Wrapf(types.ErrWebhookFailed, "status: %d", resp.StatusCode)
    }
    
    return nil
}

func (p WebhookPlugin) SendRevocation(ctx sdk.Context, config types.ConnectorConfig, credentialID string, reason string) error {
    webhookConfig := config.GetWebhook()
    
    payload := map[string]interface{}{
        "event":         "credential_revoked",
        "credential_id": credentialID,
        "reason":        reason,
        "timestamp":     ctx.BlockTime().Unix(),
    }
    
    payloadBytes, _ := json.Marshal(payload)
    signature := hmacSHA256(payloadBytes, webhookConfig.Secret)
    
    req, _ := http.NewRequest("POST", webhookConfig.Url, bytes.NewReader(payloadBytes))
    req.Header.Set("Content-Type", "application/json")
    req.Header.Set("X-Signature-256", signature)
    
    resp, err := p.httpClient.Do(req)
    if err != nil {
        return err
    }
    defer resp.Body.Close()
    
    if resp.StatusCode < 200 || resp.StatusCode >= 300 {
        return errorsmod.Wrapf(types.ErrWebhookFailed, "status: %d", resp.StatusCode)
    }
    
    return nil
}

func (p WebhookPlugin) ValidateConfig(config types.ConnectorConfig) error {
    webhookConfig := config.GetWebhook()
    if webhookConfig == nil {
        return errorsmod.Wrap(types.ErrInvalidConfig, "webhook config is nil")
    }
    if webhookConfig.Url == "" {
        return errorsmod.Wrap(types.ErrInvalidConfig, "url is required")
    }
    if _, err := url.Parse(webhookConfig.Url); err != nil {
        return errorsmod.Wrap(types.ErrInvalidConfig, "invalid url")
    }
    return nil
}

func (p WebhookPlugin) HealthCheck(ctx sdk.Context, config types.ConnectorConfig) error {
    webhookConfig := config.GetWebhook()
    
    // Ping endpoint
    req, _ := http.NewRequest("GET", webhookConfig.Url+"/health", nil)
    resp, err := p.httpClient.Do(req)
    if err != nil {
        return errorsmod.Wrap(err, "health check failed")
    }
    defer resp.Body.Close()
    
    if resp.StatusCode != 200 {
        return errorsmod.Wrapf(types.ErrHealthCheckFailed, "status: %d", resp.StatusCode)
    }
    
    return nil
}

func hmacSHA256(data []byte, secret string) string {
    mac := hmac.New(sha256.New, []byte(secret))
    mac.Write(data)
    return hex.EncodeToString(mac.Sum(nil))
}
```

---

## 🔄 Hook de Eventos (Integración con Core KYC)

```go
// x/kyc-dispatcher/keeper/hooks.go

// EventHooks se registra en x/identity para escuchar eventos KYC
type EventHooks struct {
    dispatcherKeeper Keeper
}

func (h EventHooks) AfterCredentialIssued(ctx sdk.Context, vc types.VerifiableCredential) {
    // Dispatch a todos los connectors suscritos
    if err := h.dispatcherKeeper.DispatchCredentialIssued(ctx, vc); err != nil {
        ctx.Logger().Error("Failed to dispatch credential", "error", err)
        // No fallar la transacción original, solo loguear
    }
}

func (h EventHooks) AfterCredentialRevoked(ctx sdk.Context, credentialID string, reason string) {
    if err := h.dispatcherKeeper.DispatchCredentialRevoked(ctx, credentialID, reason); err != nil {
        ctx.Logger().Error("Failed to dispatch revocation", "error", err)
    }
}
```

---

## 📋 Criterios de Aceptación (Agnosticidad)

### Funcionales:
- [ ] Un credential emitido en Cosmos se propaga a **todos** los connectors activos simultáneamente.
- [ ] La falla de un connector NO bloquea la emisión del credential ni afecta a otros connectors.
- [ ] Se pueden agregar nuevos connectors (ej. Axelar, LayerZero) sin modificar el código core de `x/identity` o `x/kyc-issuer`.
- [ ] Cada connector puede suscribirse solo a eventos específicos (ej. solo revocaciones, no emisiones).
- [ ] El sistema soporta al menos 3 tipos de connectors out-of-the-box: IBC, Wormhole, Webhook.

### Técnicos:
- [ ] Latencia de dispatch a cada connector < 500ms (sin contar latencia de red externa).
- [ ] Throughput: soporta 100 credentials/segundo sin degradación.
- [ ] Health checks automáticos cada 60 segundos por connector.
- [ ] Métricas Prometheus expuestas: `kyc_dispatcher_dispatch_total`, `kyc_dispatcher_dispatch_errors`, `kyc_dispatcher_connector_health`.

### Seguridad:
- [ ] Los connectors solo pueden ser registrados por cuentas con rol `ADMIN` o vía gobernanza.
- [ ] Las configuraciones de connectors (especialmente secrets de webhooks) están encriptadas en el state store.
- [ ] Auditoría completa: cada dispatch registra `connector_id`, `credential_id`, `timestamp`, `success/failure`.

---

## 🎯 Ejemplo de Uso: Integración con Solana

### Paso 1: Registrar Connector en Cosmos

```bash
# Via CLI o governance proposal
cosmosd tx kyc-dispatcher register-connector \
  --name="solana-mainnet" \
  --type=wormhole \
  --config='{"wormhole":{"emitter_chain_id":4,"target_chain_id":1,"target_contract":"<solana_kyc_registry_program_id>"}}' \
  --subscribed-events="credential_issued,credential_revoked" \
  --from=admin
```

### Paso 2: Emitir Credential

```bash
cosmosd tx kyc-issuer issue-credential \
  --subject-did="did:cosmos:xyz123..." \
  --level=BASIC \
  --jurisdiction="AR" \
  --from=kyc-provider
```

### Paso 3: Automáticamente:
1. `x/kyc-issuer` emite el credential y lo almacena en `x/identity`.
2. `x/identity` emite evento `credential_issued`.
3. `x/kyc-dispatcher` recibe el evento y lo enruta al connector `solana-mainnet`.
4. El plugin Wormhole empaqueta el credential y lo envía vía Wormhole.
5. Los guardianes Wormhole firman la VAA.
6. En Solana, el programa `kyc_registry` recibe la VAA y actualiza el estado KYC.
7. El Transfer Hook del DEX verifica el estado KYC antes de permitir el swap.

**Todo esto ocurre sin que el módulo `x/identity` o `x/kyc-issuer` sepa que existe Solana.**

---

## 🚀 Ventajas de esta Arquitectura Agnóstica

| Ventaja | Descripción |
| :--- | :--- |
| **Extensibilidad** | Agregar soporte para una nueva chain (ej. Avalanche vía LayerZero) requiere solo implementar un plugin, sin tocar el core. |
| **Resiliencia** | La falla de un puente cross-chain no afecta a otros. El sistema es tolerante a fallos parciales. |
| **Multi-Chain Nativo** | Un solo credential emitido en Cosmos puede ser consumido por Solana, Ethereum, Osmosis, y sistemas off-chain simultáneamente. |
| **Gobernanza Descentralizada** | Los connectors pueden ser agregados/removidos vía gobernanza on-chain, sin necesidad de upgrades del protocolo. |
| **Auditoría Centralizada** | Todos los dispatches se registran en Cosmos, proporcionando un log de auditoría único y verificable. |
| **Flexibilidad de Transporte** | Puedes usar IBC para chains Cosmos nativas, Wormhole para EVMs/Solana, y webhooks para sistemas legacy, todo desde el mismo módulo. |

---

## 📚 Referencias de Implementación

**Cosmos SDK:**
- [Cosmos SDK Module Structure](https://docs.cosmos.network/main/build/building-modules/intro)
- [IBC Go Documentation](https://ibc.cosmos.network/)
- [Cosmos SDK Events](https://docs.cosmos.network/main/learn/beginner/events)

**Wormhole:**
- [Wormhole CosmWasm Integration](https://docs.wormhole.com/wormhole/explore-wormhole/cosmwasm)
- [Wormhole Governance Actions](https://docs.wormhole.com/wormhole/explore-wormhole/governance)

**Estándares W3C:**
- [DID Core Specification](https://www.w3.org/TR/did-core/)
- [Verifiable Credentials Data Model](https://www.w3.org/TR/vc-data-model/)
- [StatusList2021Entry](https://w3c-ccg.github.io/vc-status-list-2021/)

**Patrones de Diseño:**
- [Plugin Pattern en Go](https://pkg.go.dev/plugin)
- [Event-Driven Architecture](https://www.confluent.io/design/event-driven-architecture/)
- [Strategy Pattern](https://refactoring.guru/design-patterns/strategy)

---
Para garantizar que tu arquitectura agnóstica de KYC/AML sea compatible a nivel global, interoperable entre cadenas (Cosmos ↔ Solana ↔ EVM) y resiliente ante auditorías regulatorias, debes basar tu modelo de datos y flujos en un conjunto específico de estándares internacionales. 

A continuación, detallo los estándares más comunes y respetados, divididos por capa (Regulatoria, Identidad Digital, Mensajería y Ejecución On-Chain), junto con cómo mapearlos técnicamente a tu proyecto.

---

### 1. Estándares Regulatorios y de Política (La Base)

#### **FATF (Financial Action Task Force) - GAFI en español**
Es el organismo que establece los estándares globales contra el lavado de dinero. Para criptoactivos, su directriz más crítica es la **Recomendación 16 (La "Travel Rule" o Regla de Viaje)**.
*   **Qué exige:** Los Proveedores de Servicios de Activos Virtuales (VASP, como tu DEX) deben obtener, retener y transmitir información del ordenante (origen) y del beneficiario (destino) en transferencias superiores a un umbral (típicamente 1,000 USD/EUR).
*   **Impacto técnico:** Tu sistema debe poder asociar una identidad verificada (DID) a una dirección de wallet específica y generar un comprobante criptográfico de que se realizó esta verificación antes de la transacción.

---

### 2. Estándares de Identidad Digital y Datos (Capa de Modelo)

Para que tu módulo `x/identity` en Cosmos sea verdaderamente agnóstico, debe hablar el "idioma" universal de la identidad web3.

#### **W3C Decentralized Identifiers (DID) Core Specification**
*   **Qué es:** El estándar del W3C para identificadores descentralizados.
*   **Implementación:** En lugar de inventar un formato propio, usa URIs DID. Ejemplo: `did:cosmos:1abc...` o `did:key:z6Mk...`.
*   **Compatibilidad:** Cualquier sistema (Solana, Ethereum, off-chain) que siga el estándar W3C puede resolver y verificar este DID sin conocer la lógica interna de Cosmos.

#### **W3C Verifiable Credentials (VC) Data Model v2.0**
*   **Qué es:** El estándar para representar claims (afirmaciones) verificables (ej. "Este usuario pasó KYC Nivel 2").
*   **Implementación:** Tu estructura `VerifiableCredential` en Cosmos debe ser un JSON-LD o JWT válido según este estándar.
*   **Regla de Oro (Privacidad):** El estándar fomenta el **Minimal Disclosure**. El VC on-chain *nunca* debe contener PII (Nombre, DNI). Solo debe contener: `issuer`, `subject` (DID), `claims` (ej. `{"kyc_level": 2, "jurisdiction": "AR"}`) y una `proof` criptográfica.

#### **W3C Status List 2021**
*   **Qué es:** El estándar para gestionar la **revocación** y suspensión de credenciales de manera eficiente (usando bitstrings comprimidos).
*   **Impacto técnico:** En lugar de emitir una nueva transacción de "revocación" por cada usuario (costoso en gas/CU), el emisor actualiza una única `StatusList` on-chain. El hook de Solana solo necesita leer un bit específico para saber si el KYC del usuario sigue siendo válido.

---

### 3. Estándares de Mensajería Inter-VASP (Capa de Transporte)

#### **IVMS 101 (InterVASP Messaging Standard)**
*   **Qué es:** Desarrollado por el grupo de trabajo InterVASP (respaldado por FATF), es el esquema JSON estándar para transmitir datos de la "Travel Rule" entre diferentes exchanges o protocolos.
*   **Implementación:** Cuando tu módulo `x/kyc-dispatcher` envíe datos a través de Wormhole o IBC, el payload debería ser una serialización (o un hash referenciado) de un objeto compatible con IVMS 101.
*   **Campos clave a mapear:**
    *   `originator`: DID del usuario que inicia el swap + Nombre de la institución (tu DEX).
    *   `beneficiary`: DID del usuario receptor + Dirección de wallet de destino.
    *   `transaction`: Hash de la transacción, monto, activo.

---

### 4. Estándares de Ejecución On-Chain (Capa de Contratos)

Para que tu DEX sea compatible con los ecosistemas destino, debe implementar los patrones de control de acceso nativos de cada cadena.

#### **En Solana: SPL Token-2022 Extensions**
No reinventes la rueda. Token-2022 tiene extensiones diseñadas exactamente para esto:
1.  **Transfer Hook:** Como se detalló en la Fase 5, permite ejecutar lógica personalizada (tu verificación KYC) en cada transferencia.
2.  **Permanent Delegate:** Permite a una autoridad (ej. un contrato de gobernanza o cumplimiento) congelar cuentas o transferir fondos en casos extremos de orden judicial (requerido por algunas jurisdicciones para stablecoins reguladas).
3.  **Confidential Transfers (Opcional/Futuro):** Permite ocultar montos, pero manteniendo la capacidad de que un "Auditor" designado pueda desencriptar y verificar el cumplimiento AML.

#### **En EVM (Como referencia de compatibilidad): ERC-3643 (T-REX)**
*   **Qué es:** El estándar de facto para tokens de valores (security tokens) y activos del mundo real (RWA) en Ethereum.
*   **Por qué importa:** Aunque estés en Solana/Cosmos, muchos puentes o contrapartes institucionales evaluarán tu sistema comparándolo con ERC-3643. Este estándar separa claramente:
    *   *Identity Registry:* Donde se mapean direcciones a DIDs/Estados KYC.
    *   *Compliance Smart Contract:* Donde viven las reglas (ej. "No permitir transfers a direcciones de la lista OFAC").
    *   *Token Contract:* El activo en sí.
    *   *Tu arquitectura agnóstica de Cosmos ya replica este patrón de separación de responsabilidades.*

---

### 5. Estándares de Gestión de Riesgo y Listas de Sanciones

El KYC no es solo "saber quién eres", el AML es "saber que no eres un actor de riesgo".

*   **Listas de Sanciones Globales:** Tu sistema (o el proveedor de KYC en Cosmos) debe cruzar los datos contra listas como **OFAC** (EE. UU.), **UN Sanctions** (ONU) y **EU Consolidated List**.
*   **Screening de Wallets (Chain Analysis):** Estándar de la industria integrar APIs de proveedores como **Chainalysis**, **TRM Labs** o **Elliptic**. Antes de aprobar un VC en Cosmos, el emisor debe consultar estas APIs para asegurar que la wallet del usuario no tiene exposición a mixers (Tornado Cash) o dark markets.

---

### 🗺️ Mapa de Implementación en tu Arquitectura

Para asegurar la compatibilidad, así es como debes mapear estos estándares en tu código:

| Componente en tu Arquitectura | Estándar Internacional a Aplicar | Ejemplo de Implementación Técnica |
| :--- | :--- | :--- |
| **`x/identity` (Cosmos)** | W3C DID Core + W3C VC Data Model | Estructura Protobuf que serializa a JSON-LD válido. |
| **Gestión de Revocación** | W3C Status List 2021 | Un array de bits en el estado de Cosmos, actualizado por el emisor. El hook de Solana lee este bit. |
| **Payload del Puente (Wormhole/IBC)** | IVMS 101 (InterVASP) | El `WormholePayload` contiene un hash IPFS o una versión comprimida de un mensaje IVMS 101. |
| **Programa `kyc_hook` (Solana)** | SPL Token-2022 Transfer Hook Interface | Implementación de la instrucción `execute` definida por Solana Foundation. |
| **Base de Datos Off-Chain (Emisor)** | ISO 27001 (Seguridad de la Información) | Cifrado AES-256 para los documentos PII reales, guardando solo el hash en la blockchain. |

---

A continuación presento la especificación técnica detallada de las estructuras **JSON-LD** para Credenciales Verificables (VC) bajo el estándar **W3C**, adaptadas específicamente para un flujo de KYC/AML cross-chain (Cosmos ↔ Solana). 

Incluyo las fuentes oficiales de referencia y un roadmap de implementación paso a paso, teniendo en cuenta las limitaciones de costo computacional (Compute Units) en Solana.

---

### 📚 Fuentes Oficiales y Estándares de Referencia

Antes de implementar, estas son las "biblias" técnicas que debes consultar y citar en tu documentación:

1. **W3C Verifiable Credentials Data Model v2.0**: La especificación base.  
   🔗 [https://www.w3.org/TR/vc-data-model-2.0/](https://www.w3.org/TR/vc-data-model-2.0/)
2. **W3C Decentralized Identifiers (DID) Core v1.0**: Para la estructura de los identificadores.  
   🔗 [https://www.w3.org/TR/did-core/](https://www.w3.org/TR/did-core/)
3. **W3C VC Status List 2021**: El estándar eficiente para revocación sin revelar PII.  
   🔗 [https://www.w3.org/TR/vc-status-list-2021/](https://www.w3.org/TR/vc-status-list-2021/)
4. **W3C Data Integrity Proofs (Ed25519)**: Para la firma criptográfica de la credencial.  
   🔗 [https://www.w3.org/TR/vc-data-integrity/](https://www.w3.org/TR/vc-data-integrity/)
5. **IVMS 101 (InterVASP)**: Para mapear los campos financieros.  
   🔗 [https://ivms101.io/](https://ivms101.io/)

---

### 🏗️ Estructuras JSON-LD Detalladas

#### 1. El Contexto Personalizado (`@context`)
Para que los claims de KYC sean interoperables, definimos un contexto. En la práctica, este JSON se aloja en una URL pública (ej. `https://tu-dominio.com/contexts/kyc-v1.json`) o se usa un URI W3C estándar si existe.

```json
{
  "@context": [
    "https://www.w3.org/ns/credentials/v2",
    {
      "KycCredential": "https://w3id.org/kyc#KycCredential",
      "kycLevel": "https://w3id.org/kyc#kycLevel",
      "jurisdiction": "https://w3id.org/kyc#jurisdiction",
      "associatedWallets": "https://w3id.org/kyc#associatedWallets",
      "walletType": "https://w3id.org/kyc#walletType"
    }
  ]
}
```

#### 2. La Credencial Verificable de KYC (El Payload Principal)
*⚠️ **ADVERTENCIA CRÍTICA DE PRIVACIDAD**: Nunca incluyas nombre, número de documento, dirección o fecha de nacimiento en este JSON. Solo identificadores (DIDs), niveles abstractos y hashes.*

```json
{
  "@context": [
    "https://www.w3.org/ns/credentials/v2",
    "https://tu-dominio.com/contexts/kyc-v1.json"
  ],
  "id": "urn:uuid:f4b3c2d1-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
  "type": ["VerifiableCredential", "KycCredential"],
  "issuer": {
    "id": "did:cosmos:1abc123xyz... (DID del Validador/Proveedor KYC en Cosmos)",
    "name": "Proveedor KYC Autorizado S.A."
  },
  "issuanceDate": "2026-12-28T10:00:00Z",
  "expirationDate": "2027-12-28T10:00:00Z",
  "credentialSubject": {
    "id": "did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK",
    "kycLevel": "ENHANCED",
    "jurisdiction": "AR",
    "associatedWallets": [
      {
        "address": "8x7y6z5w4v3u2t1s0r9q8p7o6n5m4l3k2j1i0h",
        "walletType": "solana"
      },
      {
        "address": "0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B",
        "walletType": "evm"
      }
    ]
  },
  "credentialStatus": {
    "id": "https://tu-dominio.com/status/123456789#0",
    "type": "StatusList2021Entry",
    "statusPurpose": "revocation",
    "statusListIndex": "42",
    "statusListCredential": "https://tu-dominio.com/status/123456789"
  },
  "proof": {
    "type": "Ed25519Signature2020",
    "created": "2026-12-28T10:00:00Z",
    "verificationMethod": "did:cosmos:1abc123xyz...#key-1",
    "proofPurpose": "assertionMethod",
    "proofValue": "z5vgK2... (Firma criptográfica base58btc del JSON canonicalizado)"
  }
}
```

#### 3. La Lista de Estado (Status List Credential)
Esta es la credencial maestra que gestiona las revocaciones. Se actualiza con poca frecuencia, pero se lee constantemente.

```json
{
  "@context": [
    "https://www.w3.org/ns/credentials/v2",
    "https://w3id.org/vc/status-list/2021/v1"
  ],
  "id": "https://tu-dominio.com/status/123456789",
  "type": ["VerifiableCredential", "StatusList2021Credential"],
  "issuer": "did:cosmos:1abc123xyz...",
  "issuanceDate": "2026-12-28T10:00:00Z",
  "credentialSubject": {
    "id": "https://tu-dominio.com/status/123456789",
    "type": "StatusList2021",
    "statusPurpose": "revocation",
    "encodedList": "H4sIAAAAAAAA_-zBMQEAAADCoPVPbQwfoAAAAAAAAAAAAAAAAAAAAIC3AYbSVKsAQAAA" 
    // Esto es una cadena base64 de una bitstring comprimida con GZIP. 
    // El bit en el índice "42" (del usuario anterior) determina si está revocado (1) o válido (0).
  },
  "proof": { ... } // Firma del emisor sobre esta lista
}
```

---

### 🗺️ Roadmap de Implementación del JSON-LD (Cosmos → Solana)

Implementar JSON-LD en blockchains de alto rendimiento como Solana tiene un desafío: **parsear JSON en la cadena es extremadamente costoso en Compute Units (CU)**. Por lo tanto, la arquitectura debe ser híbrida: el JSON-LD vive off-chain o se verifica criptográficamente, y en Solana solo se almacenan/verifican hashes o representaciones binarias compactas.

#### **Fase 1: Definición y Validación del Esquema (Off-Chain)**
**Objetivo:** Asegurar que el JSON-LD generado sea 100% compatible con el estándar W3C.
1. **Crear el archivo de contexto**: Alojar el JSON del `@context` en un servidor estático o IPFS con un hash inmutable (CID).
2. **Implementar validador en Node.js/Go**: Usar librerías como `jsonld.js` o `vc-js` (Digital Bazaar) para validar que cada credencial generada cumpla con la especificación W3C VC v2.0 antes de firmarla.
3. **Criterio de Aceptación**: El validador W3C oficial ([https://w3c.github.io/vc-data-model/validator/](https://w3c.github.io/vc-data-model/validator/)) acepta el JSON sin errores.

#### **Fase 2: Motor de Emisión en Cosmos (`x/kyc-issuer`)**
**Objetivo:** Generar y firmar la credencial en la cadena Cosmos.
1. **Mapeo Protobuf a JSON-LD**: Cuando un administrador ejecuta `MsgIssueKYC`, el keeper de Cosmos construye el objeto JSON-LD en memoria.
2. **Canonicalización y Firma**: 
   - El sistema canonicaliza el JSON-LD (URDNA2015) para garantizar que el hash sea determinista.
   - Firma el hash con la clave privada Ed25519 del validador/emisor en Cosmos.
   - Adjunta el objeto `proof` al JSON.
3. **Almacenamiento Híbrido**: 
   - *Opción A (Recomendada)*: Subir el JSON-LD completo a IPFS/Arweave. Guardar solo el **CID (Content Identifier)** y el `statusListIndex` en el estado de Cosmos.
   - *Opción B*: Almacenar el JSON-LD serializado como `bytes` en el estado de Cosmos (más costoso en gas, pero totalmente on-chain).
4. **Criterio de Aceptación**: La transacción de Cosmos emite un evento con el `credential_id` y el `ipfs_cid` (o hash).

#### **Fase 3: Transporte Cross-Chain Optimizado (Wormhole)**
**Objetivo:** Llevar la "verdad" del KYC a Solana sin pagar por transportar 2KB de JSON en cada mensaje de Wormhole.
1. **Generación de VAA (Verified Action Approval)**: El plugin de Wormhole en Cosmos no envía el JSON-LD completo. Envía un payload binario compacto (Protobuf) que contiene:
   - `subject_did_hash` (SHA-256 del DID del usuario).
   - `kyc_level` (u8).
   - `status_list_index` (u32).
   - `issuer_signature` (la prueba criptográfica del paso 2).
2. **Criterio de Aceptación**: El mensaje Wormhole es < 200 bytes, minimizando las fees de los guardianes.

#### **Fase 4: Verificación en Solana (`kyc_registry` + `kyc_hook`)**
**Objetivo:** Validar la credencial en Solana de manera eficiente en CU.
1. **Registro de Emisores de Confianza**: El programa `kyc_registry` en Solana tiene un mapa (PDA) de `issuer_pubkey` (la clave pública de Cosmos mapeada a Solana) y su `status_list_root_hash`.
2. **Verificación en el Transfer Hook**:
   - Cuando se ejecuta un swap, el hook recibe el `subject_did` y el `issuer_signature`.
   - **Paso A**: Verifica la firma Ed25519 contra la clave pública del emisor registrado (muy barato en CU).
   - **Paso B**: Consulta la `StatusList2021` (que se sincroniza periódicamente en una PDA de Solana) usando el `status_list_index`. Verifica que el bit correspondiente sea `0` (no revocado).
   - **Paso C**: Si ambas pasan, permite la transferencia.
3. **Criterio de Aceptación**: La instrucción `execute` del Transfer Hook consume < 30,000 CU adicionales por verificación.

#### **Fase 5: Auditoría y Herramientas de Desarrollo**
**Objetivo:** Demostrar cumplimiento a auditores y reguladores.
1. **Script de "Revelación Selectiva" (Off-Chain)**: Crear una herramienta CLI que, dado el DID del usuario y una firma del usuario, pueda recuperar el JSON-LD completo de IPFS y demostrar que el hash on-chain coincide, probando que el KYC es legítimo sin exponer datos en la cadena pública.
2. **Integración con IVMS 101**: Crear un adaptador que tome el `credentialSubject` del JSON-LD y lo transforme en un mensaje IVMS 101 válido para enviarlo a un VASP externo si la regulación lo exige.
3. **Criterio de Aceptación**: Un auditor externo puede ejecutar el script CLI y validar la cadena de confianza desde la wallet de Solana hasta el documento JSON-LD firmado por Cosmos.

---
