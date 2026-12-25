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
    expect(opts.skin).toBe('default');
    expect(opts.container).toBe(screen.getByTestId('castle-3d-host'));
    expect(screen.getByTestId('castle-3d-progress').textContent).toContain('灯笼 3/12');
    rerender(<CastleExterior3D prosperity={18} />);
    expect(setProsperityMock).toHaveBeenCalledWith(18);
    expect(screen.getByTestId('castle-3d-progress').textContent).toContain('灯笼 6/12');
    unmount();
    expect(disposeMock).toHaveBeenCalledTimes(1);
  });

  it('切换皮肤：释放旧场景并按新皮肤+当前繁荣度重建，外景天空背景与 HUD 同步变化', async () => {
    supportsMock.mockReturnValue(true);
    const dispose2 = vi.fn();
    const setProsperity2 = vi.fn();
    createStageMock
      .mockReturnValueOnce({ dispose: disposeMock, setProsperity: setProsperityMock })
      .mockReturnValueOnce({ dispose: dispose2, setProsperity: setProsperity2 });
    const { rerender } = render(<CastleExterior3D prosperity={9} skin="skin_star" />);
    await waitFor(() => expect(createStageMock).toHaveBeenCalledTimes(1));
    expect(createStageMock.mock.calls[0][0].skin).toBe('skin_star');
    const starBg = screen.getByTestId('castle-3d').style.backgroundImage;
    expect(screen.getByTestId('castle-3d').getAttribute('data-skin')).toBe('skin_star');
    expect(starBg).toContain('linear-gradient');
    expect(screen.getByText(/星空城堡/)).toBeTruthy();

    rerender(<CastleExterior3D prosperity={12} skin="skin_ocean" />);
    await waitFor(() => expect(createStageMock).toHaveBeenCalledTimes(2));
    expect(disposeMock).toHaveBeenCalledTimes(1);
    expect(createStageMock.mock.calls[1][0].skin).toBe('skin_ocean');
    expect(createStageMock.mock.calls[1][0].prosperity).toBe(12);
    expect(screen.getByTestId('castle-3d').getAttribute('data-skin')).toBe('skin_ocean');
    expect(screen.getByTestId('castle-3d').style.backgroundImage).not.toBe(starBg);
    expect(screen.getByTestId('castle-3d-progress').textContent).toContain('灯笼 4/12');
    expect(screen.getByText(/海洋城堡/)).toBeTruthy();
  });

  it('未知皮肤键回退到默认主题，不影响 3D 场景初始化', async () => {
    supportsMock.mockReturnValue(true);
    createStageMock.mockReturnValue({ dispose: disposeMock, setProsperity: setProsperityMock });
    render(<CastleExterior3D prosperity={3} skin="skin_nope" />);
    await waitFor(() => expect(createStageMock).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('castle-3d').getAttribute('data-skin')).toBe('default');
    expect(screen.getByText(/梦幻城堡/)).toBeTruthy();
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
