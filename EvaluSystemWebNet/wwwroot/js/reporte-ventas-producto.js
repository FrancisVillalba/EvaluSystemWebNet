(() => {
    const form = document.getElementById('product-sales-filters');
    const body = document.getElementById('product-sales-body');
    const summary = document.getElementById('product-sales-summary');
    const seller = document.getElementById('product-sales-seller');
    const product = document.getElementById('product-sales-product');
    const previous = document.getElementById('product-sales-prev');
    const next = document.getElementById('product-sales-next');
    const sizeSelect = document.getElementById('product-sales-page-size');
    const pageButtons = document.getElementById('product-sales-pages');
    const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const money = value => `Gs. ${Number(value || 0).toLocaleString('es-PY', {maximumFractionDigits: 0})}`;
    const localDate = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const today = new Date();
    form.elements.dateFrom.value = localDate(new Date(today.getFullYear(), today.getMonth(), 1));
    form.elements.dateTo.value = localDate(today);
    let optionsPromise, rows = [], page = 1, totalPages = 1, totalItems = 0, controller, version = 0, loading = false;
    let pageSize = 10;
    function renderPagination() {
        previous.disabled = loading || page <= 1;
        next.disabled = loading || page >= totalPages;
        sizeSelect.disabled = loading;
        document.getElementById('product-sales-page-label').textContent = `Página ${page} de ${totalPages}`;
        const start = Math.max(1, Math.min(page - 2, totalPages - 4));
        const end = Math.min(totalPages, start + 4);
        const numbers = [];
        if (start > 1) numbers.push(1);
        for (let i = start; i <= end; i++) numbers.push(i);
        if (end < totalPages) numbers.push(totalPages);
        pageButtons.innerHTML = numbers.map((number, i) => `${i && number - numbers[i - 1] > 1 ? '<span aria-hidden="true">…</span>' : ''}<button type="button" data-product-page="${number}" ${number === page ? 'aria-current="page"' : ''} ${loading ? 'disabled' : ''} aria-label="Ir a página ${number}">${number}</button>`).join('');
    }
    async function fetchJson(url, signal) {
        const response = await fetch(url, {signal});
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'No se pudo cargar el reporte.');
        if (!data) throw new Error('La respuesta del reporte no es válida.');
        return data;
    }
    async function options() {
        seller.disabled = true; product.disabled = true;
        try {
            const data = await fetchJson('/api/reportes/ventas-producto/opciones');
            seller.innerHTML = '<option value="">Todos</option>' + data.vendedores.map(x => `<option value="${escape(x.id)}">${escape(x.nombre)}</option>`).join('');
            product.innerHTML = '<option value="">Todos</option>' + data.productos.map(x => `<option value="${escape(x.id)}">${escape(x.nombre)}</option>`).join('');
        } finally { seller.disabled = false; product.disabled = false; }
    }
    function render() {
        const start = (page - 1) * pageSize;
        body.innerHTML = rows.map(r => `<tr>
            <td><strong>#${r.pedidoId}</strong><small style="display:block">${escape(new Date(r.fecha).toLocaleDateString('es-PY'))}</small></td>
            <td><strong>${escape(r.cliente)}</strong><small style="display:block">${escape(r.documento || '')}</small></td>
            <td>${escape(r.vendedor)}</td><td>${escape(r.producto)}</td><td>${Number(r.cantidad).toLocaleString('es-PY')}</td>
            <td>${money(r.precioUnitario)}<small style="display:block">Extra: ${money(r.extra)}</small></td>
            <td><strong>${money(r.montoVenta)}</strong></td><td><strong>${money(r.comision)}</strong><small style="display:block">${r.generaComision ? `${Number(r.porcentajeComision).toLocaleString('es-PY')} % + extra` : 'No genera comisión en este estado'}</small></td>
            </tr>`).join('') || '<tr><td colspan="8">No hay ventas para los filtros seleccionados.</td></tr>';
        document.getElementById('product-sales-page-info').textContent = totalItems ? `Mostrando ${start+1}–${start+rows.length} de ${totalItems} ítems` : '0 ítems';
        renderPagination();
    }
    async function load() {
        const request = ++version;
        controller?.abort();
        controller = new AbortController();
        const signal = controller.signal;
        loading = false;
        body.setAttribute('aria-busy', 'false');
        document.getElementById('product-sales-page-info').textContent = '';
        if (!form.reportValidity()) { rows = []; totalItems = 0; totalPages = 1; page = 1; render(); return; }
        if (form.elements.dateFrom.value > form.elements.dateTo.value) { rows = []; totalItems = 0; totalPages = 1; page = 1; render(); summary.textContent = 'La fecha desde debe ser anterior a la fecha hasta.'; return; }
        loading = true;
        renderPagination();
        body.setAttribute('aria-busy', 'true');
        body.innerHTML = '<tr><td colspan="8">Cargando ventas…</td></tr>';
        summary.textContent = '';
        try {
            optionsPromise ||= options().catch(error => { optionsPromise = null; throw error; });
            await optionsPromise;
            if (request !== version) return;
            const query = new URLSearchParams(new FormData(form));
            query.set('page', page); query.set('pageSize', pageSize);
            const data = await fetchJson(`/api/reportes/ventas-producto?${query}`, signal);
            if (request !== version) return;
            rows = data.detalles; page = data.page; totalPages = data.totalPages; totalItems = data.totalItems;
            summary.innerHTML = `<article><div class="reports-card-info"><span>Pedidos</span><strong>${data.cantidadPedidos}</strong><small>${totalItems} ítems · ${Number(data.cantidad).toLocaleString('es-PY')} unidades</small></div></article><article><div class="reports-card-info"><span>Monto vendido</span><strong>${money(data.totalVenta)}</strong><small>Total de los filtros seleccionados</small></div></article><article><div class="reports-card-info"><span>Comisión calculada</span><strong>${money(data.totalComision)}</strong><small>Total de los filtros seleccionados</small></div></article>`;
            render();
        } catch (error) {
            if (request !== version || error.name === 'AbortError') return;
            rows = []; totalItems = 0; totalPages = 1; page = 1; summary.textContent = error.message; body.innerHTML = '<tr><td colspan="8">No se pudo cargar el reporte. Cambiá un filtro o volvé a abrirlo para reintentar.</td></tr>';
            showToast(error.message, 'error');
        } finally { if (request === version) { loading = false; body.setAttribute('aria-busy', 'false'); renderPagination(); } }
    }
    function resetAndLoad() { page = 1; return load(); }
    form.addEventListener('change', resetAndLoad);
    form.addEventListener('submit', event => { event.preventDefault(); resetAndLoad(); });
    sizeSelect.addEventListener('change', () => { pageSize = Number(sizeSelect.value); resetAndLoad(); });
    previous.addEventListener('click', () => { if (!loading && page > 1) { page--; load(); } });
    next.addEventListener('click', () => { if (!loading && page < totalPages) { page++; load(); } });
    pageButtons.addEventListener('click', event => {
        const button = event.target.closest('[data-product-page]');
        if (loading || !button) return;
        const target = Number(button.dataset.productPage);
        if (target >= 1 && target <= totalPages && target !== page) { page = target; load(); }
    });
    window.productSalesReport = {load};
})();
