'use client';

/**
 * 模块渲染器（客户端）：`getModuleComponent` 出自 'use client' 文件，
 * 服务端只能「渲染」客户端组件，不能「调用」客户端函数 —— 直接在 RSC 里
 * 调它会抛 `Attempted to call getModuleComponent() from the server but
 * getModuleComponent is on the client`（digest 2181906939），整页退化成
 * 「萌可正在准备…」并触发 React #441。所以查表这一步必须留在客户端。
 */
import { createElement } from 'react';
import { getModuleComponent } from '@/lib/study-module-components';

export function ModuleRenderer({ moduleKey }: { moduleKey: string }) {
  const C = getModuleComponent(moduleKey);
  if (!C) {
    return (
      <div className="rounded-2xl p-8 bg-white/60 border-2 border-moko-purple/10 text-center text-[#8a7565]">
        🙈 这个模块还在装修中，先去看看别的吧
      </div>
    );
  }
  // createElement：查表得到的组件引用每次渲染都相同，JSX 写法会被 react-hooks/static-components 误判
  return createElement(C);
}
