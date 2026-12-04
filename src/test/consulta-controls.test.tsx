import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WriteVisibilityContext } from '@/contexts/WriteVisibilityContext';
import { Button } from '@/components/ui/button';
import { CrudTable } from '@/components/settings/CrudTable';
import { FixActions } from '@/components/reports/reconciliation/FixActions';
import type { TxDetail } from '@/hooks/useReconciliation';
import { isReadOnlyProfile } from '@/lib/writeVisibility';

afterEach(cleanup);

describe('Consulta total: available commands', () => {
  it('does not expose create, edit or delete commands and keeps read/export commands available', () => {
    const write = vi.fn(), read = vi.fn(), exportData = vi.fn();
    render(<WriteVisibilityContext.Provider value={isReadOnlyProfile(['consulta'])}>
      <Button mutation onClick={write} aria-label="create" />
      <Button mutation onClick={write} aria-label="edit" />
      <Button mutation onClick={write} aria-label="delete" />
      <Button onClick={read} aria-label="filter" />
      <Button onClick={exportData} aria-label="export" />
    </WriteVisibilityContext.Provider>);
    for (const name of ['create', 'edit', 'delete']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'filter' }));
    fireEvent.click(screen.getByRole('button', { name: 'export' }));
    expect(write).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledOnce();
    expect(exportData).toHaveBeenCalledOnce();
  });

  it('preserves commands for the existing writable profiles', () => {
    const write = vi.fn();
    render(<WriteVisibilityContext.Provider value={isReadOnlyProfile(['financeiro'])}>
      <Button mutation onClick={write} aria-label="create" />
    </WriteVisibilityContext.Provider>);
    fireEvent.click(screen.getByRole('button', { name: 'create' }));
    expect(write).toHaveBeenCalledOnce();
  });

  it('does not let a consulta user toggle record status through shared CRUD controls', () => {
    const toggle = vi.fn(), edit = vi.fn(), remove = vi.fn(), create = vi.fn();
    render(<WriteVisibilityContext.Provider value={true}>
      <CrudTable title="Records" columns={[{ key: 'name', label: 'Name' }]} data={[{ id: '1', name: 'Existing record', active: true }]} loading={false}
        onAdd={create} onEdit={edit} onDelete={remove} onToggleActive={toggle} />
    </WriteVisibilityContext.Provider>);
    fireEvent.click(screen.getByText('Ativo'));
    expect(toggle).not.toHaveBeenCalled();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('does not expose inline financial correction commands for consulta', () => {
    const apply = vi.fn();
    const item = { id: '1', competence_date: '2026-10-01' } as TxDetail;
    const lookups = { categoriesByType: { receita: [{ id: 'c', name: 'Revenue' }], despesa: [] }, units: [{ id: 'u', name: 'Unit' }], fronts: [] };
    for (const kind of ['provisionado', 'missingCategory', 'missingUnit'] as const) {
      const result = render(<WriteVisibilityContext.Provider value={true}><FixActions item={item} kind={kind} side="receita" lookups={lookups} api={{ fixing: null, apply }} /></WriteVisibilityContext.Provider>);
      expect(screen.queryAllByRole('button')).toHaveLength(0);
      expect(screen.queryAllByRole('combobox')).toHaveLength(0);
      result.unmount();
    }
    expect(apply).not.toHaveBeenCalled();
  });
});