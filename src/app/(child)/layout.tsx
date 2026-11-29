import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import Nav from '@/components/Nav';
import EyeRest from '@/components/EyeRest';
import Clock from '@/components/Clock';
import FullscreenToggle from '@/components/FullscreenToggle';
import StudyHeartbeat from '@/components/StudyHeartbeat';
import { WarmAudioOnMount } from '@/components/WarmAudioOnMount';

export default async function ChildLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'child') redirect('/dashboard');
  return (
    <div className="flex min-h-screen">
      <Nav user={user} />
      {/*
        移动端内容必须占满宽度：此前 main 常驻 pr-28（112px），390px 手机上
        正文只剩 262px，标题/徽标被挤到换行甚至溢出卡片。
        现在右侧不再预留空间，改为顶部留出 pt-16 让右上角控件不压第一屏内容。
      */}
      <main className="flex-1 min-w-0 p-4 pt-16 pb-28 md:px-8 md:pt-16 md:pb-8 safe-bottom kids-bg">
        <ErrorBoundary>{children}</ErrorBoundary>
      </main>
      {/*
        右上角浮动控件放进一个**absolute**（不是 fixed）容器：
        - fixed 会永久盖在滚动内容上，只能靠 main 右侧留白躲避，代价是手机端内容被压窄；
        - absolute 随页面滚走，给主内容让出完整宽度。
        EyeRest 与 Clock 并排，避免此前两者都在 top-3 right-3 完全重叠。
      */}
      <div className="absolute top-3 right-3 z-40 flex items-center gap-2">
        <EyeRest />
        <Clock />
      </div>
      <FullscreenToggle />
      {/* 学习时长心跳：页面在前台时每分钟报一次（切后台自动停） */}
      <StudyHeartbeat />
      {/* 🌙 空闲音频预热：弱网加固——登录后后台把 648 条静态 MP3
          拉进 SW 缓存（约 6MB，3 路并发+批间让步），此后静态朗读
          永久离线秒响（移动网络晚高峰跨网拥塞免疫）。 */}
      <WarmAudioOnMount />
    </div>
  );
}
