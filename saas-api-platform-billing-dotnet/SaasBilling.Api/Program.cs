using SaasBilling.Api.Domain;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddCors(opts =>
{
    opts.AddDefaultPolicy(p => p.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod());
});

var app = builder.Build();
app.UseCors();

app.MapGet("/api/settlement/health", () => Results.Ok(new
{
    status = "UP",
    service = "saas-api-platform-billing-dotnet",
    runtime = ".NET 8 / C#",
    timestamp = DateTimeOffset.UtcNow
}));

app.MapPost("/api/settlement/calculate", (SettlementRequest req) =>
{
    var result = SettlementCalculator.Calculate(req);
    return Results.Ok(new { code = 1000, message = "Settlement calculated", data = result });
});

app.MapPost("/api/settlement/reconcile-vietqr", (VietQrReconcileRequest req) =>
{
    var result = SettlementCalculator.ReconcileVietQr(req);
    return Results.Ok(new { code = 1000, message = "VietQR reconciliation evaluated", data = result });
});

app.Run();
