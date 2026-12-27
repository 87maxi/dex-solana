#!/bin/bash
# =============================================================================
# DEX SOLANA - Deploy to Devnet
# =============================================================================
# Usage: ./scripts/deploy-devnet.sh [--program-id <DEPLOYED_PROGRAM_ID>]
# =============================================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOLANA_DEX_DIR="${PROJECT_ROOT}/solana-dex"
WEB_DIR="${PROJECT_ROOT}/web"

log_info() {
    echo -e "${BLUE}➜${NC} $1"
}

log_success() {
    echo -e "${GREEN}✓${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

log_error() {
    echo -e "${RED}✗${NC} $1"
}

# =============================================================================
# FUNCTIONS
# =============================================================================

check_prerequisites() {
    log_info "Checking prerequisites..."
    
    # Check if connected to devnet
    local cluster
    cluster=$(solana cluster-version 2>/dev/null | grep "devnet" || echo "unknown")
    
    if [[ "$cluster" == *"devnet"* ]]; then
        log_success "Connected to Solana devnet"
    else
        log_error "Not connected to devnet"
        echo ""
        echo "Connect with: solana config set --url https://api.devnet.solana.com"
        exit 1
    fi
    
    # Check balance
    local balance
    balance=$(solana balance 2>/dev/null | awk '{print $1}' || echo "0")
    
    if [ "$balance" -lt 1 ]; then
        log_error "Insufficient SOL balance ($balance SOL)"
        echo ""
        echo "Get testnet SOL from: https://faucet.solana.com/"
        exit 1
    fi
    
    log_success "Balance: $balance SOL"
    
    # Check anchor
    if ! command -v anchor &> /dev/null; then
        log_error "anchor CLI not found"
        exit 1
    fi
    
    log_success "Anchor CLI is available"
}

get_deploy_config() {
    log_info "Reading deployment configuration..."
    
    # Check if program ID is provided
    if [ -n "$1" ]; then
        echo "$1"
        return
    fi
    
    # Try to read from Anchor.toml devnet section
    if [ -f "${SOLANA_DEX_DIR}/Anchor.toml" ]; then
        local program_id
        program_id=$(grep -A2 "\[programs.devnet\]" "${SOLANA_DEX_DIR}/Anchor.toml" 2>/dev/null | grep "solana_dex" | cut -d'"' -f4)
        
        if [ -n "$program_id" ]; then
            log_info "Found devnet program ID in Anchor.toml: $program_id"
            echo "$program_id"
            return
        fi
    fi
    
    # Generate random program ID for new deployment
    log_warning "No devnet program ID found, will generate new one"
    
    # Generate a random keypair for program ID (this is just for display)
    # In practice, you would use a specific keypair or derive from a PDA
    local random_bytes
    random_bytes=$(od -An -tx1 -N4 /dev/random | tr -d ' ')
    echo "0x${random_bytes}"
}

build_and_deploy() {
    log_info "Building program..."
    
    cd "$SOLANA_DEX_DIR"
    
    # Build
    if ! anchor build; then
        log_error "Build failed"
        exit 1
    fi
    log_success "Program built successfully"
    
    # Deploy to devnet
    log_info "Deploying to devnet..."
    
    # Get the program ID (either provided or generated)
    local program_id="$1"
    
    if [[ "$program_id" == 0x* ]]; then
        # New deployment - need to generate keypair
        log_info "New deployment - generating keypair..."
        
        local keypath="${SOLANA_DEX_DIR}/keypairs/devnet-program"
        mkdir -p "$keypath"
        
        if [ ! -f "${keypath}/key.json" ]; then
            solana keygen generate "${keypath}/key.json" --no-passphrase
            log_success "New program keypair generated"
        else
            log_info "Using existing program keypair"
        fi
        
        # Deploy with new program ID
        if ! anchor deploy --provider.cluster devnet --program-id "${keypath}/key.json"; then
            log_error "Deployment failed"
            exit 1
        fi
        
        log_success "Program deployed to devnet"
        
        # Get the deployed program ID
        program_id=$(solana address -k "${keypath}/key.json")
        echo ""
        log_success "New Program ID: $program_id"
    else
        # Update or deploy to existing program ID
        if ! anchor deploy --provider.cluster devnet --program-id "$program_id"; then
            log_error "Deployment failed (program may already exist or keypair mismatch)"
            exit 1
        fi
        
        log_success "Program updated on devnet"
    fi
}

update_anchor_config() {
    local program_id="$1"
    
    log_info "Updating Anchor.toml with devnet program ID..."
    
    cd "$SOLANA_DEX_DIR"
    
    # Update devnet program ID
    if [ -f "Anchor.toml" ]; then
        # Create backup
        cp Anchor.toml Anchor.toml.bak
        
        # Check if devnet section exists
        if grep -q "\[programs.devnet\]" Anchor.toml; then
            # Update existing
            sed -i.bak "/\[programs.devnet\]/,/}/ s/solana_dex = .*/solana_dex = \"$program_id\"/" Anchor.toml
        else
            # Add new section
            echo "" >> Anchor.toml
            echo "[programs.devnet]" >> Anchor.toml
            echo "solana_dex = \"$program_id\"" >> Anchor.toml
        fi
        
        # Clean up
        rm -f Anchor.toml.bak
        log_success "Anchor.toml updated"
    else
        log_warning "Anchor.toml not found"
    fi
}

update_env_files() {
    local program_id="$1"
    
    log_info "Updating environment files..."
    
    # Update web/.env.local if exists
    if [ -f "${WEB_DIR}/.env.local" ]; then
        sed -i.bak "s|^NEXT_PUBLIC_DEX_PROGRAM_ID=.*|NEXT_PUBLIC_DEX_PROGRAM_ID=$program_id|" "${WEB_DIR}/.env.local"
        rm -f "${WEB_DIR}/.env.local.bak"
        log_success "Updated ${WEB_DIR}/.env.local"
    else
        log_warning "No .env.local found, skipping"
    fi
    
    # Update .env.example with devnet program ID
    if [ -f "${WEB_DIR}/.env.example" ]; then
        # Only update if it's the localnet default
        if grep -q "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf" "${WEB_DIR}/.env.example"; then
            sed -i.bak "s|6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf|$program_id|" "${WEB_DIR}/.env.example"
            rm -f "${WEB_DIR}/.env.example.bak"
            log_success "Updated ${WEB_DIR}/.env.example"
        fi
    fi
}

verify_deployment() {
    local program_id="$1"
    
    log_info "Verifying deployment..."
    
    # Check if program is deployed
    local program_info
    program_info=$(solana program show "$program_id" --query owner 2>/dev/null || echo "not_found")
    
    if [ "$program_info" == "not_found" ]; then
        log_warning "Program not found on devnet (may take a moment to propagate)"
    else
        log_success "Program verified on devnet"
        echo ""
        echo "Program details:"
        solana program show "$program_id" --authorities
    fi
}

print_summary() {
    local program_id="$1"
    
    echo ""
    echo "============================================================================="
    echo "  DEPLOYMENT COMPLETE"
    echo "============================================================================="
    echo ""
    echo "Network: Devnet"
    echo "Program ID: $program_id"
    echo ""
    echo "Next Steps:"
    echo "  1. Update token mint addresses in .env.local"
    echo "  2. Test the DEX on devnet:"
    echo "     cd $WEB_DIR && npm run dev"
    echo ""
    echo "  3. Update .env.example with devnet program ID for reference"
    echo ""
    echo "============================================================================="
}

# =============================================================================
# MAIN
# =============================================================================

main() {
    echo ""
    echo "============================================================================="
    echo "  DEX SOLANA - Deploy to Devnet"
    echo "============================================================================="
    echo ""
    
    local program_id=""
    
    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --program-id)
                program_id="$2"
                shift 2
                ;;
            *)
                log_error "Unknown option: $1"
                echo "Usage: $0 [--program-id <PROGRAM_ID>]"
                exit 1
                ;;
        esac
    done
    
    # Run deployment
    check_prerequisites
    program_id=$(get_deploy_config "$program_id")
    build_and_deploy "$program_id"
    update_anchor_config "$program_id"
    update_env_files "$program_id"
    verify_deployment "$program_id"
    
    print_summary "$program_id"
}

main "$@"
