import { supabase } from '@/integrations/supabase/client';
import { attachmentPath } from '@/lib/billRules';

export interface AttachmentRef {
  id: string;
  transaction_id: string;
  file_name: string;
  file_url: string;
}

export const ATTACHMENT_ACCEPT = '.jpg,.jpeg,.png,.pdf';

/** Envia comprovantes para o bucket privado e registra cada um no lançamento. Devolve quantos falharam. */
export async function uploadTransactionFiles(userId: string, transactionId: string, files: File[]): Promise<number> {
  let failed = 0;
  for (const file of files) {
    const safeName = file.name.replace(/[^\w.\-]+/g, '_');
    const path = `${userId}/${transactionId}/${Date.now()}_${safeName}`;
    const { error: uploadError } = await supabase.storage.from('attachments').upload(path, file, { contentType: file.type });
    if (uploadError) { failed += 1; continue; }
    const { data: urlData } = supabase.storage.from('attachments').getPublicUrl(path);
    const { error } = await supabase.from('attachments').insert({
      transaction_id: transactionId,
      file_name: file.name,
      file_url: urlData.publicUrl,
      file_type: file.type,
      file_size: file.size,
      uploaded_by: userId,
    });
    if (error) failed += 1;
  }
  return failed;
}

/** Abre um anexo por um link temporário (o bucket é privado). */
export async function openAttachment(ref: Pick<AttachmentRef, 'file_url'>): Promise<boolean> {
  const path = attachmentPath(ref.file_url);
  if (!path) return false;
  const { data, error } = await supabase.storage.from('attachments').createSignedUrl(path, 300);
  if (error || !data?.signedUrl) return false;
  window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  return true;
}
