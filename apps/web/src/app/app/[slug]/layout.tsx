import Link from 'next/link';

import { logout } from '@/app/(auth)/actions';
import { Brand } from '@/components/brand';
import { OrganizationSwitcher } from '@/components/organization-switcher';
import { requireOrganization } from '@/lib/auth/authorization';

const roleLabels: Record<string, string> = {
  owner: 'Proprietário',
  admin: 'Administrador',
  manager: 'Gerente',
  operator: 'Operador',
  viewer: 'Visualizador',
};

export default async function OrganizationLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { supabase, user, organization, role } = await requireOrganization(
    slug,
    'organization:read',
  );
  const { data: memberships } = await supabase
    .from('organization_members')
    .select('role, organizations(name, slug)')
    .eq('user_id', user.id)
    .eq('status', 'active');

  const organizations = (memberships ?? []).flatMap((membership) => {
    const item = membership.organizations as unknown as { name: string; slug: string } | null;
    return item ? [item] : [];
  });

  return (
    <div className="min-h-screen">
      <header className="border-b bg-ink/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Brand compact />
          <div className="flex items-center gap-3">
            <OrganizationSwitcher current={organization.slug} organizations={organizations} />
            <form action={logout}>
              <button className="focus-ring rounded-lg px-3 py-2 text-sm text-slate-400 hover:text-white">
                Sair
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[210px_1fr]">
        <aside>
          <div className="mb-6">
            <p className="truncate font-semibold">{organization.name}</p>
            <p className="mt-1 text-xs text-slate-500">{roleLabels[role]}</p>
          </div>
          <nav className="grid gap-1 text-sm">
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}`}
            >
              Visão geral
            </Link>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/agentes`}
            >
              Agentes
            </Link>
            <p className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-[.18em] text-slate-600">
              CRM
            </p>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/crm`}
            >
              Visão comercial
            </Link>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/crm/demonstracao-governada`}
            >
              Demonstração governada
            </Link>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/crm/contatos`}
            >
              Contatos
            </Link>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/crm/empresas`}
            >
              Empresas
            </Link>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/crm/leads`}
            >
              Leads
            </Link>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/crm/pipeline`}
            >
              Pipeline
            </Link>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/crm/atividades`}
            >
              Atividades
            </Link>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/crm/operacoes/fila`}
            >
              Fila de Trabalho
            </Link>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/crm/operacoes`}
            >
              Automações e SLA
            </Link>
            <Link
              className="focus-ring rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-900 hover:text-white"
              href={`/app/${slug}/configuracoes`}
            >
              Configurações
            </Link>
          </nav>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
