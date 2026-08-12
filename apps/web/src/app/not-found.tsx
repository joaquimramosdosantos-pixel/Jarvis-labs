import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-5 text-center">
      <div>
        <p className="font-[var(--font-display)] text-7xl font-semibold text-cyan-300">404</p>
        <h1 className="mt-4 text-2xl font-semibold">Página não encontrada</h1>
        <Link href="/" className="mt-7 inline-block text-sm text-cyan-200">
          Voltar ao início
        </Link>
      </div>
    </main>
  );
}
