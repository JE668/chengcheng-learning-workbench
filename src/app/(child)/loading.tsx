export default function ChildLoading() {
  return (
    <div className="max-w-3xl mx-auto py-20 flex flex-col items-center justify-center text-center">
      <div className="text-6xl mb-4 animate-bounce">🐰</div>
      <p className="font-bold text-[#5b4032]">萌可正在准备…</p>
      <div className="mt-4 h-2 w-40 overflow-hidden rounded-full bg-[#f0e2d3]">
        <div className="h-full animate-pulse rounded-full bg-gradient-to-r from-[#f8b27a] to-[#ee8f6b]" />
      </div>
    </div>
  );
}
