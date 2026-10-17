using EvaluSystemWebNet.Services;
using Microsoft.AspNetCore.Mvc;

namespace EvaluSystemWebNet.Controllers;

[ApiController]
[Route("api/[controller]")]
public class PagosController : ControllerBase
{
    private readonly IBackendApiClient _backendApiClient;

    public PagosController(IBackendApiClient backendApiClient)
    {
        _backendApiClient = backendApiClient;
    }

    [HttpGet("revision-pagos/problemas/excel")]
    public async Task<IActionResult> ExportProblemasPago(CancellationToken cancellationToken)
    {
        var result = await _backendApiClient.GetResultAsync<ExcelFileDto>(
            $"api/Pagos/revision-pagos/problemas/excel{Request.QueryString}", cancellationToken);
        if (!result.IsSuccess || result.Value is null || string.IsNullOrWhiteSpace(result.Value.Bytes))
            return StatusCode(502, new { message = result.ErrorMessage ?? "No se pudo exportar el reporte de problemas." });
        return File(Convert.FromBase64String(result.Value.Bytes), result.Value.ContentType, result.Value.FileName);
    }

    [HttpGet("revision-pagos")]
    public async Task<IActionResult> GetRevisionPagos(CancellationToken cancellationToken)
    {
        var result = await _backendApiClient.GetResultAsync<System.Text.Json.JsonElement>(
            $"api/Pagos/revision-pagos{Request.QueryString}", cancellationToken);
        return result.IsSuccess ? Ok(result.Value)
            : StatusCode(502, new { message = result.ErrorMessage ?? "No se pudieron cargar los pagos." });
    }

    [HttpPut("revision-pagos/{pedidoId:int}")]
    public async Task<IActionResult> RevisarPago(int pedidoId, [FromBody] object request, CancellationToken cancellationToken)
    {
        var result = await _backendApiClient.PutResultAsync<object>(
            $"api/Pagos/revision-pagos/{pedidoId}", request, cancellationToken);
        return result.IsSuccess ? NoContent()
            : StatusCode(502, new { message = result.ErrorMessage ?? "No se pudo guardar la revisión." });
    }

}
