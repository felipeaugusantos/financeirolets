import { useReadOnlyProfile } from '@/contexts/WriteVisibilityContext';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import React, { useState, useEffect } from 'react';

export interface FieldConfig {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'select' | 'textarea' | 'date';
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  /** Texto de apoio exibido abaixo do campo. */
  hint?: string;
  onAdd?: (draft: FormValues) => void;
}

/** Valores brutos do formulário (strings dos inputs/selects); cada tela converte para o tipo da tabela. */
export type FormValues = Record<string, string | number | boolean | null>;

interface CrudDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (data: FormValues) => Promise<boolean | string>;
  title: string;
  fields: FieldConfig[];
  initialData?: FormValues;
  contentClassName?: string;
  onDraftChange?: (draft: FormValues) => void;
}

export function CrudDialog({ open, onClose, onSave, title, fields, initialData, contentClassName, onDraftChange }: CrudDialogProps) {
  const readOnly = useReadOnlyProfile();
  const [form, setForm] = useState<FormValues>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      const defaults: FormValues = {};
      fields.forEach(f => {
        const val = initialData?.[f.name];
        if (f.type === 'select' && (val === null || val === undefined || val === '')) {
          // Find if there's a __none__ option
          const hasNone = f.options?.some(o => o.value === '__none__');
          defaults[f.name] = hasNone ? '__none__' : '';
        } else {
          defaults[f.name] = val ?? '';
        }
      });
      setForm(defaults);
    }
  }, [open, initialData, fields]);

  const handleSave = async () => {
    if (readOnly) return;
    setSaving(true);
    const ok = await onSave(form);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className={contentClassName ?? "rounded-2xl max-w-md"}>
        <DialogHeader>
          <DialogTitle className="font-heading">{readOnly ? title.replace(/^Editar /, 'Consultar ') : title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {fields.map(f => (
            <div key={f.name} className="space-y-1.5">
              <Label htmlFor={f.name} className="text-xs font-medium">{f.label}</Label>
              {f.type === 'select' ? (
                <Select disabled={readOnly} value={String(form[f.name] || '')} onValueChange={v => setForm(p => ({ ...p, [f.name]: v }))}>
                  <SelectTrigger id={f.name}><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    {f.options?.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : f.type === 'textarea' ? (
                <Textarea readOnly={readOnly}
                  id={f.name}
                  value={String(form[f.name] || '')}
                  onChange={e => setForm(p => ({ ...p, [f.name]: e.target.value }))}
                  placeholder={f.placeholder}
                  className="rounded-xl"
                />
              ) : (
                <Input readOnly={readOnly}
                  id={f.name}
                  type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                  value={String(form[f.name] || '')}
                  onChange={e => setForm(p => ({ ...p, [f.name]: f.type === 'number' ? Number(e.target.value) : e.target.value }))}
                  placeholder={f.placeholder}
                  className="rounded-xl"
                />
              )}
              {f.hint && <p className="text-[11px] text-muted-foreground">{f.hint}</p>}
              {f.onAdd && <Button mutation variant="ghost" size="sm" onClick={() => { onDraftChange?.(form); f.onAdd?.(form); }}>+ Adicionar</Button>}
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
          <Button mutation onClick={handleSave} disabled={saving} className="rounded-xl">{saving ? 'Salvando...' : 'Salvar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
