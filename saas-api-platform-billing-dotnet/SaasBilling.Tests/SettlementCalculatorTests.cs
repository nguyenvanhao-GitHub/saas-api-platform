using SaasBilling.Api.Domain;
using Xunit;

namespace SaasBilling.Tests;

public class SettlementCalculatorTests
{
    [Fact]
    public void Calculate_TieredVolumeWithDiscountAndVat_ReturnsExactAmounts()
    {
        var req = new SettlementRequest("TIERED", 50m, 15000, 10m, 0.10m, 25000m);
        var res = SettlementCalculator.Calculate(req);

        Assert.Equal(60m, res.OverageAmountUsd);
        Assert.Equal(11m, res.DiscountUsd);
        Assert.Equal(9.90m, res.VatUsd);
        Assert.Equal(108.90m, res.TotalUsd);
        Assert.Equal(2722500L, res.TotalVnd);
    }

    [Fact]
    public void ReconcileVietQr_MatchesInvoiceNumberAndAmount()
    {
        var ok = SettlementCalculator.ReconcileVietQr(
            new VietQrReconcileRequest("CK thanh toan SAAS INV-2026-0042", 1250000, 1250000));
        Assert.True(ok.Matched);
        Assert.Equal("INV-2026-0042", ok.InvoiceNumber);
        Assert.Equal("SETTLED", ok.Status);

        var shortPay = SettlementCalculator.ReconcileVietQr(
            new VietQrReconcileRequest("INV-2026-0042", 1000000, 1250000));
        Assert.False(shortPay.Matched);
        Assert.Equal("UNDERPAID", shortPay.Status);
    }
}
