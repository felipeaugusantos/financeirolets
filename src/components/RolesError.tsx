import { Button } from '@/components/ui/button';

/** A leitura do perfil falhou: não é o mesmo que não ter permissão. Recarregar refaz todas as leituras. */
export function RolesError() {
  return (
    <div role="alert" className="space-y-3 p-8 text-center text-muted-foreground">
      <p>Não foi possível verificar suas permissões.</p>
      <Button variant="outline" size="sm" className="rounded-xl" onClick={() => window.location.reload()}>
        Tentar novamente
      </Button>
    </div>
  );
}
