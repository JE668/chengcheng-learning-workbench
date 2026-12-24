import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const { supportsMock, reducedMock, createStageMock, disposeMock, setProsperityMock } = vi.hoisted(
  () => ({
    supportsMock: vi.fn(() => false),
    reducedMock: vi.fn(() => false),
    createStageMock: vi.fn(),
    disposeMock: vi.fn(),
    setProsperityMock: vi.fn(),
  })
);

vi.mock('@/components/adventure/adventure-3d-model', () => ({
  supportsWebGL: supportsMock,
  prefersReducedMotion: reducedMock,
}));

vi.mock('./castle-exterior-scene', () => ({
  createCastleStage: createStageMock,
}));

import { CastleExterior3D, lanternPreview } from './CastleExterior3D';

describe('CastleExterior3D', () => {
  beforeEach(() => {
    supportsMock.mockReset().mockReturnValue(false);
    reducedMock.mockReset().mockReturnValue(false);
    createStageMock.mockReset();
    disposeMock.mockReset();
    setProsperityMock.mockReset();
  });

  it('lanternPreview 把繁荣度映射为 0..12 盏灯笼', () => {
    expect(lanternPreview(0)).toBe(0);
    expect(lanternPreview(-8)).toBe(0);
    expect(lanternPreview(Number.NaN)).toBe(0);
    expect(lanternPreview(8)).toBe(3);
    expect(lanternPreview(18)).toBe(6);
    expect(lanternPreview(999)).toBe(12);
  });

  it('WebGL 不可用时显示毛毡兜底提示，不加载 3D 场景', () => {
    render(<CastleExterior3D prosperity={9} />);
    expect(screen.getByTestId('castle-3d-fallback')).toBeTruthy();
    expect(screen.getByText('3D 城堡外景暂不可用')).toBeTruthy();
    expect(createStageMock).not.toHaveBeenCalled();
  });

  it('WebGL 可用时懒加载场景，繁荣度变化同步灯笼并在卸载时释放', async () => {
    supportsMock.mockReturnValue(true);
    createStageMock.mockReturnValue({ dispose: disposeMock, setProsperity: setProsperityMock });
    const { rerender, unmount } = render(<CastleExterior3D prosperity={9} />);
    await waitFor(() => expect(createStageMock).toHaveBeenCalledTimes(1));
    const opts = createStageMock.mock.calls[0][0];
    expect(opts.prosperity).toBe(9);
    expect(opts.reducedMotion).toBe(false);
    expect(opts.container).toBe(screen.getByTestId('castle-3d-host'));
    expect(screen.getByTestId('castle-3d-progress').textContent).toContain('灯笼 3/12');
    rerender(<CastleExterior3D prosperity={18} />);
    expect(setProsperityMock).toHaveBeenCalledWith(18);
    expect(screen.getByTestId('castle-3d-progress').textContent).toContain('灯笼 6/12');
    unmount();
    expect(disposeMock).toHaveBeenCalledTimes(1);
  });

  it('场景初始化抛错时退回兜底卡，页面其余部分照常', async () => {
    supportsMock.mockReturnValue(true);
    createStageMock.mockImplementation(() => {
      throw new Error('gl context lost');
    });
    render(<CastleExterior3D prosperity={3} />);
    await waitFor(() => expect(screen.getByTestId('castle-3d-fallback')).toBeTruthy());
    expect(disposeMock).not.toHaveBeenCalled();
  });
});
