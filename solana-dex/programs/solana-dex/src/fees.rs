// SPDX-License-Identifier: MIT

use anchor_lang::prelude::*;

pub const FEE_DENOMINATOR: u64 = 10000;
pub const TOTAL_FEE_RATE: u64 = 30;
pub const PROTOCOL_FEE_RATE: u64 = 10;
pub const LP_FEE_RATE: u64 = 20;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Default)]
pub struct FeeBreakdown {
    pub total_fee: u64,
    pub protocol_fee: u64,
    pub pool_fee: u64,
}

impl FeeBreakdown {
    pub fn calculate_from_input(amount_in: u64) -> Self {
        let total_fee = (amount_in * TOTAL_FEE_RATE) / FEE_DENOMINATOR;
        let protocol_fee = (total_fee * PROTOCOL_FEE_RATE) / TOTAL_FEE_RATE;
        let pool_fee = total_fee - protocol_fee;
        FeeBreakdown { total_fee, protocol_fee, pool_fee }
    }

    pub fn calculate_from_output(amount_out: u64) -> Self {
        let total_fee = (amount_out * TOTAL_FEE_RATE) / FEE_DENOMINATOR;
        let protocol_fee = (total_fee * PROTOCOL_FEE_RATE) / TOTAL_FEE_RATE;
        let pool_fee = total_fee - protocol_fee;
        FeeBreakdown { total_fee, protocol_fee, pool_fee }
    }

    pub fn protocol_from_total(total_fee: u64) -> u64 {
        (total_fee * PROTOCOL_FEE_RATE) / TOTAL_FEE_RATE
    }

    pub fn lp_from_total(total_fee: u64) -> u64 {
        total_fee - Self::protocol_from_total(total_fee)
    }

    pub fn total_from_protocol(protocol_fee: u64) -> u64 {
        (protocol_fee * TOTAL_FEE_RATE) / PROTOCOL_FEE_RATE
    }

    pub fn total_from_lp(lp_fee: u64) -> u64 {
        (lp_fee * TOTAL_FEE_RATE) / LP_FEE_RATE
    }
}

#[error_code]
pub enum FeeError {
    #[msg("Fee calculation overflow")]
    FeeCalculationOverflow,
    #[msg("Invalid fee rate")]
    InvalidFeeRate,
    #[msg("Fee amount cannot be negative")]
    NegativeFeeAmount,
    #[msg("Division by zero in fee calculation")]
    FeeDivisionByZero,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_fee_breakdown_from_input() {
        let fees = FeeBreakdown::calculate_from_input(1_000_000);
        assert_eq!(fees.total_fee, 3_000);
        assert_eq!(fees.protocol_fee, 1_000);
        assert_eq!(fees.pool_fee, 2_000);
    }

    #[test]
    fn test_fee_breakdown_from_output() {
        let fees = FeeBreakdown::calculate_from_output(1_000_000);
        assert_eq!(fees.total_fee, 3_000);
        assert_eq!(fees.protocol_fee, 1_000);
        assert_eq!(fees.pool_fee, 2_000);
    }

    #[test]
    fn test_zero_amount() {
        let fees = FeeBreakdown::calculate_from_input(0);
        assert_eq!(fees.total_fee, 0);
        assert_eq!(fees.protocol_fee, 0);
        assert_eq!(fees.pool_fee, 0);
    }

    #[test]
    fn test_large_amount() {
        let fees = FeeBreakdown::calculate_from_input(1_000_000_000_000);
        assert_eq!(fees.total_fee, 3_000_000_000);
        assert_eq!(fees.protocol_fee, 1_000_000_000);
        assert_eq!(fees.pool_fee, 2_000_000_000);
    }

    #[test]
    fn test_constants() {
        assert_eq!(FEE_DENOMINATOR, 10_000);
        assert_eq!(TOTAL_FEE_RATE, 30);
        assert_eq!(PROTOCOL_FEE_RATE, 10);
        assert_eq!(LP_FEE_RATE, 20);
        assert_eq!(PROTOCOL_FEE_RATE + LP_FEE_RATE, TOTAL_FEE_RATE);
    }

    #[test]
    fn test_protocol_from_total() {
        assert_eq!(FeeBreakdown::protocol_from_total(3000), 1000);
        assert_eq!(FeeBreakdown::protocol_from_total(100), 33);
    }

    #[test]
    fn test_lp_from_total() {
        assert_eq!(FeeBreakdown::lp_from_total(3000), 2000);
        assert_eq!(FeeBreakdown::lp_from_total(100), 67);
    }

    #[test]
    fn test_total_from_protocol() {
        assert_eq!(FeeBreakdown::total_from_protocol(1000), 3000);
    }

    #[test]
    fn test_total_from_lp() {
        assert_eq!(FeeBreakdown::total_from_lp(2000), 3000);
    }

    #[test]
    fn test_edge_cases() {
        let fees = FeeBreakdown::calculate_from_input(1);
        assert_eq!(fees.total_fee, 0);

        let fees = FeeBreakdown::calculate_from_input(334);
        assert_eq!(fees.total_fee, 1);
    }
}
