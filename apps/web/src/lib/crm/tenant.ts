export function assertSameOrganization(
  expectedOrganizationId: string,
  records: { organization_id: string }[],
) {
  if (records.some((record) => record.organization_id !== expectedOrganizationId)) {
    throw new Error('Referência externa à organização atual.');
  }
}

export function buildTenantSearch(value: string): string {
  return value.replaceAll('%', '\\%').replaceAll('_', '\\_').replaceAll(',', ' ').slice(0, 100);
}
