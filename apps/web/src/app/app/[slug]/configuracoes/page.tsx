import { OrganizationSettingsForm } from '@/components/app-forms';
import { requireOrganization } from '@/lib/auth/authorization';

export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { organization } = await requireOrganization(slug, 'organization:update');
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[.22em] text-cyan-300">
        Administração
      </p>
      <h1 className="mt-3 font-[var(--font-display)] text-4xl font-semibold tracking-tight">
        Configurações
      </h1>
      <p className="mt-2 text-slate-500">
        Dados gerais da organização. O endereço exclusivo não pode ser alterado nesta versão.
      </p>
      <div className="surface mt-8 p-6 sm:p-8">
        <OrganizationSettingsForm
          slug={slug}
          name={organization.name}
          segment={organization.segment}
        />
      </div>
    </div>
  );
}
