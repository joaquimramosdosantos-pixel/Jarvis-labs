'use client';

import { useRouter } from 'next/navigation';

export function OrganizationSwitcher({
  current,
  organizations,
}: {
  current: string;
  organizations: { name: string; slug: string }[];
}) {
  const router = useRouter();
  return (
    <select
      aria-label="Organização selecionada"
      value={current}
      onChange={(event) => router.push(`/app/${event.target.value}`)}
      className="focus-ring max-w-40 rounded-lg border bg-slate-950 px-3 py-2 text-sm"
    >
      {organizations.map((organization) => (
        <option key={organization.slug} value={organization.slug}>
          {organization.name}
        </option>
      ))}
    </select>
  );
}
