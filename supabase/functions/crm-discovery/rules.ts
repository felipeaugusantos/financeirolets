import { z } from 'zod';

/** CNAEs com maior chance de comprar coffee break/eventos corporativos; o termo guia a busca no Google Maps. */
export const CNAE_TARGETS = [
  { code: '6911701', label: 'Serviços advocatícios', term: 'escritório de advocacia' },
  { code: '6920601', label: 'Contabilidade', term: 'escritório de contabilidade' },
  { code: '8630503', label: 'Clínicas médicas', term: 'clínica médica' },
  { code: '8630504', label: 'Clínicas odontológicas', term: 'clínica odontológica' },
  { code: '6422100', label: 'Bancos múltiplos / agências', term: 'agência bancária' },
  { code: '6821801', label: 'Imobiliárias', term: 'imobiliária' },
  { code: '8513900', label: 'Escolas (ensino fundamental)', term: 'escola' },
  { code: '8531700', label: 'Faculdades', term: 'faculdade' },
  { code: '6201501', label: 'Desenvolvimento de software', term: 'empresa de software' },
  { code: '7020400', label: 'Consultoria empresarial', term: 'consultoria empresarial' },
  { code: '8230001', label: 'Organização de eventos', term: 'organizadora de eventos' },
  { code: '5510801', label: 'Hotéis', term: 'hotel' },
  { code: '4511101', label: 'Concessionárias de veículos', term: 'concessionária de veículos' },
  { code: '8411600', label: 'Administração pública', term: 'prefeitura secretaria' },
  { code: '9430800', label: 'Associações e sindicatos', term: 'associação sindicato' },
  { code: '8650099', label: 'Laboratórios e saúde', term: 'laboratório de análises clínicas' },
] as const;
export const cnaeTarget = (code: string) => CNAE_TARGETS.find(c => c.code === code.replace(/\D/g, ''));

export const discoverySchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('cnpj'), unitId: z.guid(), cnpj: z.string().transform(s => s.replace(/[./\-\s]/g, '')).pipe(z.string().regex(/^\d{14}$/, 'Informe um CNPJ com 14 dígitos')) }),
  z.object({ mode: z.literal('cnae'), unitId: z.guid(), cnae: z.string().transform(s => s.replace(/\D/g, '')).refine(c => !!cnaeTarget(c), 'Escolha um CNAE da lista'), location: z.string().trim().min(3).max(160) }),
  z.object({ mode: z.literal('location'), unitId: z.guid(), segment: z.string().trim().min(2).max(100), location: z.string().trim().min(3).max(160) }),
]);
export type DiscoveryInput = z.input<typeof discoverySchema>;
export interface DiscoveredCompany {
  external_id: string;
  name: string;
  document: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  segment: string | null;
  source: 'brasilapi' | 'google_maps';
  website: string | null;
  registry_status?: string;
  attributions?: { provider: string; uri: string | null }[];
}
const text = (v: unknown): string | null => typeof v === 'string' && v.trim() ? v.trim().slice(0, 1000) : null;
export function fromCnpj(data: Record<string, unknown>): DiscoveredCompany {
  const document = text(data.cnpj)?.replace(/\D/g, '') ?? null;
  const name = text(data.nome_fantasia) || text(data.razao_social);
  if (!name || !document || document.length !== 14) throw new Error('Cadastro de CNPJ incompleto');
  return {
    external_id: `cnpj:${document}`, name, document,
    address: [data.logradouro, data.numero, data.complemento, data.bairro, data.municipio, data.uf, data.cep].map(text).filter(Boolean).join(', ') || null,
    phone: text(data.ddd_telefone_1), email: text(data.email), segment: text(data.cnae_fiscal_descricao),
    source: 'brasilapi', website: null, registry_status: text(data.descricao_situacao_cadastral) ?? undefined,
  };
}
export function fromPlace(data: Record<string, unknown>): DiscoveredCompany | null {
  const id = text(data.id);
  const display = data.displayName as { text?: unknown } | undefined;
  const name = text(display?.text);
  if (!id || !name) return null;
  const type = data.primaryTypeDisplayName as { text?: unknown } | undefined;
  const attr = Array.isArray(data.attributions) ? data.attributions as { provider?: unknown; providerUri?: unknown }[] : [];
  return { external_id: `google:${id}`, name, document: null, address: text(data.formattedAddress), phone: text(data.nationalPhoneNumber), email: null, segment: text(type?.text), source: 'google_maps', website: text(data.websiteUri), attributions: attr.map(a => ({ provider: text(a.provider) ?? 'Google Maps', uri: text(a.providerUri) })) };
}
export function duplicateCompany<T extends { id: string; unit_id: string; owner_id: string; document: string | null; external_id?: string | null }>(candidate: DiscoveredCompany, companies: T[], unit: string, owner: string): T | undefined {
  return companies.find(c => c.unit_id === unit && c.owner_id === owner && ((candidate.document && c.document?.replace(/\D/g, '') === candidate.document) || c.external_id === candidate.external_id));
}
export function companyImport(candidate: DiscoveredCompany, unit_id: string, owner_id: string, interest: string) {
  if (!['coffee_break', 'evento_corporativo', 'encomenda'].includes(interest)) throw new Error('Interesse inválido');
  return { name: candidate.name, document: candidate.document, phone: candidate.phone, email: candidate.email, address: candidate.address, segment: candidate.segment, external_id: candidate.external_id, source: candidate.source, unit_id, owner_id, interest, status: 'novo', notes: [candidate.website ? `Site: ${candidate.website}` : '', candidate.registry_status ? `Situação cadastral: ${candidate.registry_status}` : '', ...(candidate.attributions ?? []).map(a => `Fonte: ${a.provider}${a.uri ? ` — ${a.uri}` : ''}`)].filter(Boolean).join('\n') || null };
}
/** Falha de um provedor externo, já traduzida: o que vai ao cliente (status + mensagem) e o que pode ir ao log. */
export interface ProviderFailure { status: number; error: string; log: { provider: 'brasilapi' | 'google_maps'; providerStatus: number; reason?: string } }

/** Motivos do Google que viram mensagem útil e podem ser registrados (lista fechada: nada do corpo vai ao log). */
const KNOWN_REASONS = ['API_KEY_HTTP_REFERRER_BLOCKED', 'API_KEY_SERVICE_BLOCKED'] as const;

function knownReason(body: string): string | undefined {
  try {
    const details = (JSON.parse(body) as { error?: { details?: { reason?: unknown }[] } })?.error?.details;
    const found = Array.isArray(details) ? details.find(d => typeof d?.reason === 'string')?.reason : undefined;
    return (KNOWN_REASONS as readonly string[]).includes(found as string) ? (found as string) : undefined;
  } catch { return undefined; }
}

/** Status que devolvemos ao cliente: nunca repassa 401/403 do provedor (pareceria problema de login do usuário). */
function ourStatus(providerStatus: number): number {
  if (providerStatus === 404) return 404;
  if (providerStatus === 429) return 429;
  if (providerStatus === 400 || providerStatus === 422) return 400;
  if (providerStatus === 503 || providerStatus === 504) return 503;
  return 502;
}

/** BrasilAPI (consulta de CNPJ). O corpo da resposta NÃO é usado nem devolvido. */
export function cnpjFailure(providerStatus: number): ProviderFailure {
  const status = ourStatus(providerStatus);
  const error = status === 404 ? 'CNPJ não encontrado'
    : status === 429 ? 'Consulta de CNPJ temporariamente limitada. Tente mais tarde.'
    : status === 400 ? 'CNPJ inválido para consulta'
    : 'Consulta de CNPJ indisponível';
  return { status, error, log: { provider: 'brasilapi', providerStatus } };
}

/** Google Places. O corpo só é lido para reconhecer o motivo (lista fechada) e escolher a mensagem; nunca é devolvido. */
export function mapsFailure(providerStatus: number, body: string): ProviderFailure {
  const reason = providerStatus === 403 ? knownReason(body) : undefined;
  const status = ourStatus(providerStatus);
  let error = 'Não foi possível buscar empresas no Google Maps';
  if (status === 429) error = 'Consulta ao Google Maps temporariamente limitada. Tente mais tarde.';
  else if (providerStatus === 403) {
    error = reason === 'API_KEY_HTTP_REFERRER_BLOCKED'
      ? 'A chave de servidor do Google Maps restringe sites. No Google Cloud, altere a restrição dessa chave para Nenhuma ou Endereços IP.'
      : reason === 'API_KEY_SERVICE_BLOCKED'
        ? 'A chave de servidor não permite Places API (New). Habilite essa API na lista de APIs permitidas no Google Cloud.'
        : 'Google Maps negou a consulta. Confira as permissões da chave de servidor no Google Cloud.';
  }
  return { status, error, log: { provider: 'google_maps', providerStatus, reason } };
}
