export default function CrmLoading() {
  return (
    <div className="animate-pulse">
      <div className="h-10 w-72 rounded bg-slate-900" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-32 rounded-2xl bg-slate-900" />
        ))}
      </div>
    </div>
  );
}
