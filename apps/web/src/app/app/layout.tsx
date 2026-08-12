import { requireUser } from '@/lib/auth/authorization';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
