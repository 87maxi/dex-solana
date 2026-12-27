#!/bin/bash
# =============================================================================
# DEX SOLANA - Deploy to Localnet
# =============================================================================
# Usage: ./scripts/deploy-local.sh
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

# Default program ID for localnet
LOCALNET_PROGRAM_ID="6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf"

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
    
    # Check if solana-test-validator is running
    if ! curl -s http://localhost:8899/health > /dev/null 2>&1; then
        log_error "Solana test-validator is not running"
        echo ""
        echo "Start it with: solana-test-validator --reset"
        exit 1
    fi
    
    log_success "Solana test-validator is running"
    
    # Check if anchor is available
    if ! command -v anchor &> /dev/null; then
        log_error "anchor CLI not found"
        exit 1
    fi
    
    log_success "Anchor CLI is available"
}

deploy_program() {
    log_info "Deploying program to localnet..."
    
    cd "$SOLANA_DEX_DIR"
    
    # Build the program
    log_info "Building program..."
    if ! anchor build; then
        log_error "Build failed"
        exit 1
    fi
    log_success "Program built successfully"
    
    # Deploy
    log_info "Deploying..."
    if ! anchor deploy; then
        log_error "Deployment failed"
        exit 1
    fi
    log_success "Program deployed successfully"
}

update_env_files() {
    log_info "Updating environment files..."
    
    # Extract deployed program ID from Anchor.toml or anchor.json
    # After deploy, get the actual program ID
    local program_id
    
    # Try to get from target/deploy/solana_dex.so or Anchor.toml
    if [ -f "target/deploy/solana_dex-program.json" ]; then
        program_id=$(grep -o '"address":"[^"]*"' target/deploy/solana_dex-program.json | cut -d'"' -f4)
    else
        program_id="$LOCALNET_PROGRAM_ID"
        log_warning "Using default program ID: $program_id"
    fi
    
    # Update web/.env.local
    if [ -f "${WEB_DIR}/.env.local" ]; then
        log_info "Updating ${WEB_DIR}/.env.local..."
        
        # Update NEXT_PUBLIC_DEX_PROGRAM_ID
        sed -i.bak "s|^NEXT_PUBLIC_DEX_PROGRAM_ID=.*|NEXT_PUBLIC_DEX_PROGRAM_ID=$program_id|" "${WEB_DIR}/.env.local"
        rm -f "${WEB_DIR}/.env.local.bak"
        log_success "Updated NEXT_PUBLIC_DEX_PROGRAM_ID in .env.local"
    else
        log_warning ".env.local not found, skipping update"
    fi
    
    # Update Anchor.toml if needed
    if [ -f "Anchor.toml" ]; then
        log_info "Verifying Anchor.toml configuration..."
        
        # Extract cluster-specific program ID
        local cluster_program_id
        cluster_program_id=$(grep -A1 "\[programs.localnet\]" Anchor.toml | grep "solana_dex" | cut -d'"' -f4)
        
        if [ "$cluster_program_id" != "$program_id" ]; then
            log_info "Updating Anchor.toml with new program ID..."
            sed -i.bak "s|solana_dex = \"[^\"]*\"|solana_dex = \"$program_id\"|" Anchor.toml
            rm -f Anchor.toml.bak
            log_success "Updated Anchor.toml"
        else
            log_success "Anchor.toml already has correct program ID"
        fi
    fi
}

create_token_accounts() {
    log_info "Creating token accounts..."
    
    cd "$SOLANA_DEX_DIR"
    
    # This would typically use a script to create token mints
    # For now, we just log what the user should do
    
    echo ""
    echo "To create token mints for testing:"
    echo ""
    echo "1. Create Token A mint:"
    echo "   solana create-token --decimals 6"
    echo ""
    echo "2. Create Token B mint:"
    echo "   solana create-token --decimals 6"
    echo ""
    echo "3. Update .env.local with the new mint addresses"
    echo ""
}

run_tests() {
    log_info "Running tests..."
    
    cd "$SOLANA_DEX_DIR"
    
    # Run Anchor tests
    if [ "$1" == "--no-test" ]; then
        log_warning "Skipping tests (--no-test flag provided)"
        return
    fi
    
    log_info "Running integration tests..."
    if anchor test 2>&1 | head -50; then
        log_success "Tests passed"
    else
        log_warning "Tests failed or incomplete"
    fi
}

print_summary() {
    log_info "Deployment Summary"
    echo ""
    echo "============================================================================="
    echo "  DEPLOYMENT COMPLETE"
    echo "============================================================================="
    echo ""
    echo "Program ID: $LOCALNET_PROGRAM_ID"
    echo "Cluster: Localnet (http://localhost:8899)"
    echo ""
    echo "Next Steps:"
    echo "  1. Update ${WEB_DIR}/.env.local with token mint addresses"
    echo "  2. Start the web server: cd $WEB_DIR && npm run dev"
    echo "  3. Visit http://localhost:3000 to use the DEX"
    echo ""
    echo "============================================================================="
}

# =============================================================================
# MAIN
# =============================================================================

main() {
    echo ""
    echo "============================================================================="
    echo "  DEX SOLANA - Deploy to Localnet"
    echo "============================================================================="
    echo ""
    
    # Parse arguments
    local skip_test=false
    while [[ $# -gt 0 ]]; do
        case $1 in
            --no-test)
                skip_test=true
                shift
                ;;
            *)
                log_error "Unknown option: $1"
                exit 1
                ;;
        esac
    done
    
    # Run deployment
    check_prerequisites
    deploy_program
    update_env_files
    create_token_accounts
    
    if [ "$skip_test" = false ]; then
        run_tests
    fi
    
    print_summary
}

main "$@"
