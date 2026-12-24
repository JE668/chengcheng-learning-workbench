export default function ParentLoading() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center">
      <div className="text-6xl mb-4 animate-bounce">🐰</div>
      <p className="font-bold text-[#5b4032]">家长中心加载中…</p>
      <div className="mt-4 h-2 w-40 overflow-hidden rounded-full bg-[#f0e2d3]">
        <div className="h-full animate-pulse rounded-full bg-gradient-to-r from-[#f8b27a] to-[#ee8f6b]" />
      </div>
    </div>
  );
}
