(() => {
    const filters = document.getElementById('payment-filters');
    const body = document.getElementById('payment-rows');
    const summary = document.getElementById('payment-summary');
    const dialog = document.getElementById('payment-dialog');
    const comment = document.getElementById('payment-comment');
    let selectedId, rows = [], loading = false, saving = false, page = 1;
    const pageSize = 15;
    const stateInput = filters.elements.estado;
    function setDefaultDates() {
        const today = new Date();
        const yearMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
        filters.elements.dateFrom.value = `${yearMonth}-01`;
        filters.elements.dateTo.value = `${yearMonth}-${String(today.getDate()).padStart(2, '0')}`;
    }
    setDefaultDates();
    const labels = { PENDIENTE: 'Pendientes de revisión', PROBLEMA: 'Con problemas', OK: 'Aprobados' };
    function updatePage() {
        const start = (page - 1) * pageSize;
        document.getElementById('payment-page-info').textContent = rows.length ? `${start + 1}–${Math.min(start + pageSize, rows.length)} de ${rows.length} pedidos` : '0 pedidos';
        document.getElementById('payment-prev').disabled = loading || page <= 1;
        document.getElementById('payment-next').disabled = loading || page * pageSize >= rows.length;
    }
    const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const money = value => `Gs. ${Number(value || 0).toLocaleString('es-PY')}`;
    const date = value => value ? new Date(value).toLocaleString('es-PY') : '';
    function params(state) {
        const query = new URLSearchParams(new FormData(filters));
        if (state) query.set('estado', state);
        return query;
    }
    async function getRows(state) {
        const response = await fetch(`/api/pagos/revision-pagos?${params(state)}`);
        if (!response.ok) { const error = await response.json().catch(() => null); throw new Error(error?.message || 'No se pudieron cargar los pagos.'); }
        return response.json();
    }
    function render() {
        document.getElementById('payment-count').textContent = rows.length;
        document.getElementById('payment-total').textContent = money(rows.reduce((sum, r) => sum + Number(r.pedido.montoPagado || 0), 0));
        summary.textContent = `${rows.length} pedidos encontrados`;
        page = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
        body.innerHTML = rows.length ? rows.slice((page - 1) * pageSize, page * pageSize).map(r => {
            const p = r.pedido;
            const proofs = (p.comprobantesTransferencia || []).map((proof, index) => {
                const query = new URLSearchParams({ ruta: proof.ruta, inline: 'true', nombreDescarga: proof.nombre || '' });
                return `<a class="payments-proof" href="/api/archivos/download?${escape(query)}" target="_blank" rel="noopener" aria-label="Abrir comprobante ${index + 1} del pedido ${p.pedidoId}">↗ Comprobante ${index + 1}</a>`;
            }).join('');
            const badge = r.estado === 'OK' ? ['ok', 'Aprobado'] : r.estado === 'PROBLEMA' ? ['problem', 'Con problema'] : ['pending', 'Por revisar'];
            return `<tr><td><strong>${escape(r.cliente)}</strong><small>${escape(r.telefono || 'Sin teléfono')}</small><div class="payments-order"><span>#${p.pedidoId}</span><span>${escape(date(p.fecha))}</span></div><small>Vendedor: ${escape(p.vendedor)}</small></td><td class="payments-amount"><strong>${money(p.montoPagado)}</strong><small>Total: ${money(p.totalVenta)}</small></td><td>${proofs || '<span class="payments-muted">Sin comprobante</span>'}</td><td><span class="payments-badge payments-badge-${badge[0]}">${badge[1]}</span>${r.comentario ? `<p class="payments-note">${escape(r.comentario)}</p>` : ''}<small>${escape(date(r.fechaRevision))}${r.usuarioId ? ` · Usuario ${r.usuarioId}` : ''}</small></td><td>${r.estado !== 'OK' ? `<div class="payments-actions"><button class="payments-action payments-action-ok" type="button" data-ok="${p.pedidoId}" aria-label="Aprobar pago del pedido ${p.pedidoId}">${r.estado === 'PROBLEMA' ? 'Resolver / OK' : '✓ OK'}</button><button class="payments-action payments-action-problem" type="button" data-problem="${p.pedidoId}" aria-label="Registrar problema en pedido ${p.pedidoId}">${r.estado === 'PROBLEMA' ? 'Editar' : 'No · Problema'}</button></div>` : '<span class="payments-muted">Revisión completada</span>'}</td></tr>`;
        }).join('') : '<tr><td colspan="5" class="payments-empty"><strong>No hay pagos en esta vista</strong><p>Probá otra pestaña o ajustá los filtros de búsqueda.</p></td></tr>';
        updatePage();
    }
    async function load() {
        if (loading) return;
        if (!filters.reportValidity()) return;
        if (filters.elements.dateFrom.value && filters.elements.dateTo.value && filters.elements.dateFrom.value > filters.elements.dateTo.value) {
            showToast('La fecha desde debe ser anterior a la fecha hasta.', 'error'); return;
        }
        loading = true;
        document.querySelectorAll('.payments-tabs button, #payment-filters button').forEach(el => el.disabled = true);
        body.setAttribute('aria-busy', 'true');
        summary.textContent = 'Actualizando pagos…';
        body.innerHTML = '<tr><td colspan="5" class="payments-empty">Cargando pagos…</td></tr>';
        updatePage();
        try { rows = await getRows(); render(); }
        catch (error) { rows = []; render(); body.innerHTML = '<tr><td colspan="5" class="payments-empty"><strong>No se pudieron cargar los pagos</strong><p>Volvé a aplicar los filtros para reintentar.</p></td></tr>'; document.getElementById('payment-count').textContent = '—'; document.getElementById('payment-total').textContent = '—'; summary.textContent = error.message; showToast(error.message, 'error'); }
        finally { loading = false; body.setAttribute('aria-busy', 'false'); document.querySelectorAll('.payments-tabs button, #payment-filters button').forEach(el => el.disabled = false); updatePage(); }
    }
    async function save(id, estado, comentario) {
        const response = await fetch(`/api/pagos/revision-pagos/${id}`, {method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({estado, comentario})});
        if (!response.ok) { const error = await response.json().catch(() => null); throw new Error(error?.message || 'No se pudo guardar la revisión.'); }
        dialog.close();
        await load();
        showToast('Revisión guardada.', 'success');
    }
    filters.addEventListener('submit', event => { event.preventDefault(); page = 1; load(); });
    document.querySelectorAll('[data-payment-state]').forEach(button => button.addEventListener('click', () => {
        if (loading || saving) return;
        stateInput.value = button.dataset.paymentState;
        document.getElementById('export-problems').hidden = stateInput.value !== 'PROBLEMA';
        document.querySelectorAll('[data-payment-state]').forEach(tab => { const active = tab === button; tab.classList.toggle('active', active); tab.setAttribute('aria-pressed', String(active)); });
        document.getElementById('payment-view-label').textContent = labels[stateInput.value];
        document.getElementById('payment-list-title').textContent = labels[stateInput.value];
        document.getElementById('payment-guide').textContent = stateInput.value === 'PROBLEMA' ? 'Consultá las observaciones. Cuando el problema esté resuelto, marcá Resolver / OK.' : stateInput.value === 'OK' ? 'Consultá los pagos aprobados y sus datos de revisión.' : 'Verificá el comprobante y marcá OK. Si hay un problema, registrá el motivo.';
        page = 1; load();
    }));
    document.getElementById('reset-filters').addEventListener('click', () => { const state = stateInput.value; filters.reset(); stateInput.value = state; setDefaultDates(); page = 1; load(); });
    document.getElementById('payment-prev').addEventListener('click', () => { if (page > 1) { page--; render(); } });
    document.getElementById('payment-next').addEventListener('click', () => { if (page * pageSize < rows.length) { page++; render(); } });
    body.addEventListener('click', async event => {
        if (saving || loading) return;
        const problem = event.target.closest('[data-problem]');
        if (problem) {
            selectedId = Number(problem.dataset.problem);
            comment.value = rows.find(r => r.pedido.pedidoId === selectedId)?.comentario || '';
            const row = rows.find(r => r.pedido.pedidoId === selectedId);
            document.getElementById('payment-dialog-context').textContent = `Pedido #${selectedId} · ${row.cliente} · ${money(row.pedido.montoPagado)}`;
            document.getElementById('payment-dialog-title').textContent = row.estado === 'PROBLEMA' ? 'Editar problema' : 'Registrar problema';
            comment.setCustomValidity('');
            document.getElementById('payment-comment-count').textContent = `${comment.value.length} / 2000`;
            dialog.showModal(); comment.focus(); return;
        }
        const ok = event.target.closest('[data-ok]');
        if (!ok) return;
        ok.disabled = true;
        saving = true;
        try { await save(Number(ok.dataset.ok), 'OK', rows.find(r => r.pedido.pedidoId === Number(ok.dataset.ok))?.comentario); }
        catch (error) { showToast(error.message, 'error'); ok.disabled = false; }
        finally { saving = false; }
    });
    ['cancel-review', 'close-review'].forEach(id => document.getElementById(id).addEventListener('click', () => { if (!saving) dialog.close(); }));
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    document.getElementById('payment-review-form').addEventListener('submit', async event => {
        event.preventDefault();
        if (saving) return;
        if (!comment.value.trim()) { comment.setCustomValidity('Escriba el problema.'); comment.reportValidity(); return; }
        const button = event.submitter; button.disabled = true; saving = true; button.textContent = 'Guardando…';
        try { await save(selectedId, 'PROBLEMA', comment.value.trim()); }
        catch (error) { showToast(error.message, 'error'); }
        finally { saving = false; button.disabled = false; button.textContent = 'Guardar problema'; }
    });
    comment.addEventListener('input', () => { comment.setCustomValidity(''); document.getElementById('payment-comment-count').textContent = `${comment.value.length} / 2000`; });
    document.getElementById('export-problems').addEventListener('click', async event => {
        if (stateInput.value !== 'PROBLEMA' || loading) return;
        if (!filters.reportValidity()) return;
        const button = event.currentTarget; button.disabled = true; button.textContent = 'Preparando Excel…';
        try {
            const response = await fetch(`/api/pagos/revision-pagos/problemas/excel?${params('PROBLEMA')}`);
            if (!response.ok) { const error = await response.json().catch(() => null); throw new Error(error?.message || 'No se pudo exportar el reporte.'); }
            const url = URL.createObjectURL(await response.blob());
            const link = document.createElement('a'); link.href = url; link.download = 'problemas-pagos.xlsx'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) { showToast(error.message, 'error'); }
        finally { button.disabled = false; button.textContent = 'Exportar problemas Excel (.xlsx)'; }
    });
    load();
})();
