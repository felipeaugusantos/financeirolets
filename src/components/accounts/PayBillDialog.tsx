import { useEffect, useRef, useState } from 'react';
import { Banknote, Building2, Copy, Paperclip, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import SelectWithAdd from '@/components/ui/select-with-add';
import { useToast } from '@/hooks/use-toast';
import { todayLocalISO } from '@/lib/utils';
import { settlementAmounts } from '@/lib/billRules';
import { ATTACHMENT_ACCEPT } from '@/lib/attachments';
import type { BillRow, SettleInput } from '@/hooks/useBills';

export const PAYMENT_METHODS = [
  { value: 'pix', label: 'PIX' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'transferencia', label: 'Transferência' },
  { value: 'cartao_debito', label: 'Cartão Débito' },
  { value: 'cartao_credito', label: 'Cartão Crédito' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'outro', label: 'Outro' },
];

const PIX_LABELS: Record<string, string> = {
  cpf: 'CPF', cnpj: 'CNPJ', email: 'E-mail', telefone: 'Telefone', aleatoria: 'Chave Aleatória',
};

const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** "1.234,56", "1234,56" ou "1234.56" → número; vazio vale zero. */
export function parseMoney(text: string): number {
  const t = text.trim();
  if (!t) return 0;
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) ? n : NaN;
}

interface Props {
  bill: BillRow | null;
  accounts: { id: string; name: string }[];
  onAddAccount: (data: Record<string, string>) => Promise<string | null>;
  onClose: () => void;
  onConfirm: (bill: BillRow, input: SettleInput) => Promise<boolean>;
}

export default function PayBillDialog({ bill, accounts, onAddAccount, onClose, onConfirm }: Props) {
  const { toast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [date, setDate] = useState(todayLocalISO());
  const [method, setMethod] = useState('pix');
  const [accountId, setAccountId] = useState('');
  const [interest, setInterest] = useState('');
  const [discount, setDiscount] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!bill) return;
    setDate(todayLocalISO());
    setMethod(bill.payment_method || 'pix');
    setAccountId(bill.account_id || '');
    setInterest('');
    setDiscount('');
    setFiles([]);
  }, [bill]);

  const paying = bill?.type !== 'receita';
  const today = todayLocalISO();
  const interestValue = parseMoney(interest);
  const discountValue = parseMoney(discount);
  const invalidNumbers = Number.isNaN(interestValue) || Number.isNaN(discountValue);
  const settlement = bill && !invalidNumbers
    ? settlementAmounts({ amount: bill.amount, tax_amount: bill.tax_amount, interest: interestValue, discount: discountValue })
    : null;
  const problem = invalidNumbers
    ? 'Informe juros e desconto em reais, por exemplo 12,50.'
    : settlement?.error
      ?? (!date ? 'Informe a data.' : date > today ? 'A data não pode ser no futuro.' : null);

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: 'Copiado!' });
  };

  const submit = async () => {
    if (!bill || problem) return;
    setSaving(true);
    const ok = await onConfirm(bill, {
      date,
      method,
      accountId: accountId || undefined,
      interest: interestValue,
      discount: discountValue,
      files,
    });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog open={!!bill} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-heading">{paying ? 'Confirmar Pagamento' : 'Confirmar Recebimento'}</DialogTitle>
        </DialogHeader>

        {bill && (
          <div className="space-y-4">
            <div className="bg-muted rounded-lg p-3 space-y-1">
              <p className="text-sm font-medium">{bill.description}</p>
              <p className="text-xl font-bold font-heading text-primary">{fmt(Number(bill.net_amount))}</p>
              {bill.partner?.name && <p className="text-xs text-muted-foreground">{bill.partner.name}</p>}
            </div>

            {paying && bill.partner && (bill.partner.pix_key || bill.partner.bank_name) && (
              <div className="border rounded-lg p-3 space-y-2">
                <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Building2 className="h-3 w-3" /> Dados Bancários
                </p>
                {bill.partner.pix_key && (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">PIX ({PIX_LABELS[bill.partner.pix_key_type || ''] || 'Chave'})</p>
                      <p className="text-sm font-mono break-all">{bill.partner.pix_key}</p>
                    </div>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 shrink-0" aria-label="Copiar chave PIX" onClick={() => copy(bill.partner!.pix_key!)}>
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
                {bill.partner.bank_name && (
                  <div className="text-xs space-y-0.5">
                    <p>Banco: {bill.partner.bank_name}</p>
                    {bill.partner.bank_agency && <p>Agência: {bill.partner.bank_agency}</p>}
                    {bill.partner.bank_account && <p>Conta: {bill.partner.bank_account}</p>}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="pay-date" className="text-xs text-muted-foreground">{paying ? 'Data do pagamento' : 'Data do recebimento'}</Label>
                <Input id="pay-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Forma de Pagamento</Label>
                <Select value={method} onValueChange={setMethod}>
                  <SelectTrigger aria-label="Forma de Pagamento"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-xs text-muted-foreground">Conta</Label>
              <SelectWithAdd
                value={accountId}
                onValueChange={setAccountId}
                options={accounts}
                placeholder="Selecione..."
                noneLabel="Selecione..."
                addLabel="+ Nova Conta"
                dialogTitle="Nova Conta"
                extraFields={[{ key: 'type', label: 'Tipo', type: 'select', options: [
                  { value: 'banco', label: 'Banco' }, { value: 'caixa', label: 'Caixa' }, { value: 'carteira', label: 'Carteira Digital' },
                ] }]}
                onAdd={onAddAccount}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="pay-interest" className="text-xs text-muted-foreground">Juros / multa (R$)</Label>
                <Input id="pay-interest" inputMode="decimal" placeholder="0,00" value={interest} onChange={(e) => setInterest(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="pay-discount" className="text-xs text-muted-foreground">Desconto (R$)</Label>
                <Input id="pay-discount" inputMode="decimal" placeholder="0,00" value={discount} onChange={(e) => setDiscount(e.target.value)} />
              </div>
            </div>

            {settlement?.adjusted && !settlement.error && (
              <div className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-xs space-y-1">
                <p className="flex justify-between text-sm font-semibold">
                  <span>{paying ? 'Total a pagar' : 'Total a receber'}</span>
                  <span>{fmt(settlement.net_amount)}</span>
                </p>
                <p className="text-muted-foreground">
                  A conta passa a valer esse total. O valor original fica nas observações.
                </p>
              </div>
            )}

            <div>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept={ATTACHMENT_ACCEPT}
                className="hidden"
                aria-label="Comprovante"
                onChange={(e) => {
                  if (e.target.files) setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
                  e.target.value = '';
                }}
              />
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => fileInput.current?.click()}>
                <Paperclip className="h-3.5 w-3.5" /> Anexar comprovante
              </Button>
              {files.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {files.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 text-xs bg-muted rounded-md px-2 py-1">
                      <span className="truncate">{f.name}</span>
                      <button type="button" aria-label={`Remover ${f.name}`} onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}>
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {problem && <p role="alert" className="text-xs text-destructive">{problem}</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button mutation onClick={submit} disabled={saving || !!problem}>
            <Banknote className="h-4 w-4 mr-1" />
            {saving ? 'Processando...' : 'Confirmar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
