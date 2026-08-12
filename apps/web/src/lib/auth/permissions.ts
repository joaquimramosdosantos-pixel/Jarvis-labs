export const organizationRoles = ['owner', 'admin', 'manager', 'operator', 'viewer'] as const;

export type OrganizationRole = (typeof organizationRoles)[number];
export type Permission =
  | 'organization:read'
  | 'organization:update'
  | 'members:read'
  | 'members:manage'
  | 'agents:read'
  | 'agents:create'
  | 'agents:update'
  | 'agents:disable'
  | 'activity:read'
  | 'crm:read'
  | 'crm:write'
  | 'crm:pipeline:manage'
  | 'crm:export'
  | 'crm:automation:manage'
  | 'crm:automation:run';

const rolePermissions: Record<OrganizationRole, ReadonlySet<Permission>> = {
  owner: new Set([
    'organization:read',
    'organization:update',
    'members:read',
    'members:manage',
    'agents:read',
    'agents:create',
    'agents:update',
    'agents:disable',
    'activity:read',
    'crm:read',
    'crm:write',
    'crm:pipeline:manage',
    'crm:export',
    'crm:automation:manage',
    'crm:automation:run',
  ]),
  admin: new Set([
    'organization:read',
    'organization:update',
    'members:read',
    'members:manage',
    'agents:read',
    'agents:create',
    'agents:update',
    'agents:disable',
    'activity:read',
    'crm:read',
    'crm:write',
    'crm:pipeline:manage',
    'crm:export',
    'crm:automation:manage',
    'crm:automation:run',
  ]),
  manager: new Set([
    'organization:read',
    'members:read',
    'agents:read',
    'agents:create',
    'agents:update',
    'agents:disable',
    'activity:read',
    'members:manage',
    'crm:read',
    'crm:write',
    'crm:pipeline:manage',
    'crm:export',
    'crm:automation:manage',
    'crm:automation:run',
  ]),
  operator: new Set([
    'organization:read',
    'members:read',
    'agents:read',
    'agents:create',
    'crm:read',
    'crm:write',
    'crm:export',
    'crm:automation:run',
  ]),
  viewer: new Set(['organization:read', 'members:read', 'agents:read', 'crm:read', 'crm:export']),
};

export function can(role: OrganizationRole, permission: Permission): boolean {
  return rolePermissions[role].has(permission);
}

export function isOrganizationRole(value: string): value is OrganizationRole {
  return organizationRoles.includes(value as OrganizationRole);
}
