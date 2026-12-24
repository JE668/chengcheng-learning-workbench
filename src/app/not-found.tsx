import Link from 'next/link';

/** 404：和全站毛毡皮肤一致，给迷路的小朋友一条回家的路 */
export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#fff6ec] px-6 text-center text-[#5b4032]">
      <div className="felt-card felt-cream felt-stitched w-full max-w-md rounded-[2rem] px-8 py-10">
        <div className="mb-3 text-6xl">🧭</div>
        <h1 className="mb-2 text-2xl font-black text-[#5b4032]">哎呀，萌可迷路了～</h1>
        <p className="mb-6 text-sm text-[#6b5040]">
          这个页面好像躲在毛毡城堡的某个角落，回小屋里找找吧。
        </p>
        <Link
          href="/home"
          className="inline-block rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-6 py-3 font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] transition active:translate-y-0.5"
        >
          🏠 回萌可小屋
        </Link>
      </div>
    </div>
  );
}
