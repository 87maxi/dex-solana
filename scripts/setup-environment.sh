#!/bin/bash
# =============================================================================
# DEX SOLANA - Setup Environment Script
# =============================================================================
# This script automates the initial setup of the DEX Solana project
# Usage: ./scripts/setup-environment.sh [--force]
# =============================================================================

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB_DIR="${PROJECT_ROOT}/web"
SOLANA_DEX_DIR="${PROJECT_ROOT}/solana-dex"

# Required tools
REQUIRED_TOOLS=(
    "rustc"
    "cargo"
    "anchor"
    "solana-cli"
    "node"
    "npm"
)

# =============================================================================
# FUNCTIONS
# =============================================================================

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

check_tool() {
    if ! command -v "$1" &> /dev/null; then
        log_error "$1 is not installed"
        return 1
    fi
    return 0
}

get_version() {
    case "$1" in
        "rustc") rustc --version | cut -d' ' -f2 ;;
        "cargo") cargo --version | cut -d' ' -f2 ;;
        "solana") solana-cli-version | cut -d' ' -f2 ;;
        "node") node --version | cut -d'v' -f2 ;;
        "npm") npm --version | cut -d'v' -f2 ;;
        "anchor") anchor --version | cut -d' ' -f2 ;;
    esac
}

check_dependencies() {
    log_info "Checking required tools..."
    
    local missing_tools=()
    
    for tool in "${REQUIRED_TOOLS[@]}"; do
        if ! check_tool "$tool"; then
            missing_tools+=("$tool")
        fi
    done
    
    if [ ${#missing_tools[@]} -eq 0 ]; then
        log_success "All required tools are installed"
        return 0
    else
        log_error "Missing tools: ${missing_tools[*]}"
        echo ""
        echo "Install instructions:"
        echo "  Rust: https://doc.rust-lang.org/cargo/getting-started/installation.html"
        echo "  Solana: https://docs.solana.com/cli/install-solana-cli-tools"
        echo "  Anchor: https://docs.anth.dev/anchor/overview"
        echo "  Node.js: https://nodejs.org/"
        return 1
    fi
}

check_anchor_version() {
    log_info "Checking Anchor version..."
    
    local current_version=$(anchor --version 2>/dev/null | cut -d' ' -f2 || echo "unknown")
    local required_version="0.32.1"
    
    log_info "Current: $current_version | Required: ~$required_version"
    
    if [[ "$current_version" == *"anchor-cli"* ]]; then
        log_success "Anchor CLI installed"
    else
        log_warning "Anchor CLI might not be properly installed"
        log_info "Install with: cargo install --locked anchor-cli"
    fi
}

setup_web_environment() {
    log_info "Setting up web environment..."
    
    cd "$WEB_DIR"
    
    # Check if .env exists
    if [ ! -f .env.local ]; then
        log_info "Creating .env.local from .env.example..."
        cp .env.example .env.local
        log_success ".env.local created"
    else
        log_info ".env.local already exists"
    fi
    
    # Check if node_modules exists
    if [ ! -d node_modules ]; then
        log_info "Installing npm dependencies..."
        npm install
        log_success "npm dependencies installed"
    else
        log_success "npm dependencies already installed"
    fi
    
    # Verify TypeScript compilation
    log_info "TypeScript checking..."
    if npm run lint 2>/dev/null; then
        log_success "TypeScript linting passed"
    else
        log_warning "TypeScript linting has issues (non-fatal)"
    fi
}

setup_solana_dex_environment() {
    log_info "Setting up Solana DEX environment..."
    
    cd "$SOLANA_DEX_DIR"
    
    # Check Anchor.toml configuration
    log_info "Validating Anchor.toml..."
    if anchor check 2>/dev/null; then
        log_success "Anchor configuration valid"
    else
        log_warning "Anchor configuration check failed"
    fi
    
    # Try to build the program
    log_info "Building Anchor program..."
    if anchor build 2>/dev/null; then
        log_success "Anchor program built successfully"
    else
        log_warning "Anchor program build failed (non-fatal, may need validator)"
    fi
    
    # Check for tests
    if [ -f "tests/solana-dex.ts" ]; then
        log_success "Integration tests found"
    fi
}

print_config_summary() {
    echo ""
    echo "============================================================================="
    echo "CONFIGURATION SUMMARY"
    echo "============================================================================="
    echo ""
    echo "Project: DEX Solana"
    echo "Root: $PROJECT_ROOT"
    echo ""
    echo "Environment:"
    echo "  - Web: $WEB_DIR"
    echo "  - Solana DEX: $SOLANA_DEX_DIR"
    echo ""
    echo "Dependencies:"
    for tool in "${REQUIRED_TOOLS[@]}"; do
        local version=$(get_version "$tool")
        echo "  - $tool: $version"
    done
    echo ""
    echo "============================================================================="
}

print_next_steps() {
    echo ""
    echo "============================================================================="
    echo "NEXT STEPS"
    echo "============================================================================="
    echo ""
    echo "1. Configure environment variables:"
    echo "   - Edit $WEB_DIR/.env.local with your actual values"
    echo "   - Update NEXT_PUBLIC_DEX_PROGRAM_ID after deployment"
    echo "   - Update NEXT_PUBLIC_TOKEN_A_MINT and NEXT_PUBLIC_TOKEN_B_MINT"
    echo ""
    echo "2. Start local Solana cluster:"
    echo "   solana-test-validator --reset"
    echo ""
    echo "3. Deploy the program:"
    echo "   cd $SOLANA_DEX_DIR && anchor deploy"
    echo ""
    echo "4. Update .env.local with the deployed program ID"
    echo ""
    echo "5. Start the web server:"
    echo "   cd $WEB_DIR && npm run dev"
    echo ""
    echo "6. Run tests:"
    echo "   - Unit tests: cd $SOLANA_DEX_DIR && cargo test"
    echo "   - Integration tests: cd $SOLANA_DEX_DIR && anchor test"
    echo ""
    echo "============================================================================="
}

# =============================================================================
# MAIN
# =============================================================================

main() {
    local force=false
    
    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --force)
                force=true
                shift
                ;;
            *)
                log_error "Unknown option: $1"
                exit 1
                ;;
        esac
    done
    
    echo ""
    echo "============================================================================="
    echo "  DEX SOLANA - Environment Setup"
    echo "============================================================================="
    echo ""
    
    # Check dependencies
    if ! check_dependencies; then
        log_error "Please install missing tools and run again"
        exit 1
    fi
    
    # Check versions
    check_anchor_version
    
    # Setup web environment
    setup_web_environment
    
    # Setup Solana DEX environment
    setup_solana_dex_environment
    
    # Print summary
    print_config_summary
    
    # Print next steps
    print_next_steps
    
    log_success "Setup completed successfully!"
}

# Run main function
main "$@"
