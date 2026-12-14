using System.Text.RegularExpressions;

namespace SaasBilling.Api.Domain;

public record SettlementRequest(
    string PlanType,
    decimal BasePriceUsd,
    long RequestsUsed,
    decimal DiscountPercent = 0m,
    decimal VatRate = 0.10m,
    decimal VndExchangeRate = 25450m
);

public record SettlementResult(
    string PlanType,
    decimal BaseAmountUsd,
    decimal OverageAmountUsd,
    decimal DiscountUsd,
    decimal VatUsd,
    decimal TotalUsd,
    long TotalVnd
);

public record VietQrReconcileRequest(
    string TransferContent,
    long ReceivedAmountVnd,
    long ExpectedAmountVnd
);

public record VietQrReconcileResult(
    bool Matched,
    string? InvoiceNumber,
    long DifferenceVnd,
    string Status
);

public static partial class SettlementCalculator
{
    [GeneratedRegex(@"INV-\d{4}-\d+", RegexOptions.IgnoreCase)]
    private static partial Regex InvoiceRegex();

    public static SettlementResult Calculate(SettlementRequest req)
    {
        var plan = (req.PlanType ?? "TIERED").Trim().ToUpperInvariant();
        var baseAmt = Math.Max(0m, req.BasePriceUsd);
        var calls = Math.Max(0L, req.RequestsUsed);

        decimal overage = plan switch
        {
            "FIXED" => 0m,
            "METERED" => Math.Round(Math.Max(0L, calls - 1000L) * 0.005m, 2),
            _ => CalculateTieredOverage(calls)
        };

        var subtotal = Math.Round(baseAmt + overage, 2);
        var pct = Math.Clamp(req.DiscountPercent, 0m, 100m);
        var discount = Math.Round(subtotal * (pct / 100m), 2);
        var taxable = Math.Max(0m, subtotal - discount);
        var vat = Math.Round(taxable * req.VatRate, 2);
        var totalUsd = Math.Round(taxable + vat, 2);
        var totalVnd = (long)Math.Round(totalUsd * req.VndExchangeRate, 0);

        return new SettlementResult(plan, baseAmt, overage, discount, vat, totalUsd, totalVnd);
    }

    private static decimal CalculateTieredOverage(long calls)
    {
        var tier2 = Math.Min(Math.Max(0L, calls - 1000L), 9000L);
        var tier3 = Math.Max(0L, calls - 10000L);
        return Math.Round(tier2 * 0.005m + tier3 * 0.003m, 2);
    }

    public static VietQrReconcileResult ReconcileVietQr(VietQrReconcileRequest req)
    {
        var match = InvoiceRegex().Match(req.TransferContent ?? string.Empty);
        if (!match.Success)
        {
            return new VietQrReconcileResult(false, null, req.ReceivedAmountVnd - req.ExpectedAmountVnd, "UNMATCHED_MEMO");
        }

        var diff = req.ReceivedAmountVnd - req.ExpectedAmountVnd;
        var matched = diff >= 0;
        var status = matched ? "SETTLED" : "UNDERPAID";
        return new VietQrReconcileResult(matched, match.Value.ToUpperInvariant(), diff, status);
    }
}
