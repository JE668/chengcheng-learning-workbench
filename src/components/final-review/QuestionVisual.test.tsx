import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QuestionVisual } from './QuestionVisual';

describe('QuestionVisual', () => {
  it('没有素材时不渲染任何东西', () => {
    const { container } = render(<QuestionVisual />);
    expect(container).toBeEmptyDOMElement();
  });

  it('计数器：十位 1 颗、个位 7 颗，共 8 颗珠子', () => {
    render(<QuestionVisual visual={{ kind: 'abacus', tens: 1, ones: 7 }} />);
    expect(screen.getByTestId('question-visual')).toHaveAttribute('data-visual-kind', 'abacus');
    expect(screen.getByTestId('abacus-tens').textContent).toContain('1');
    expect(screen.getByTestId('abacus-ones').textContent).toContain('7');
    expect(
      screen.getByTestId('abacus').querySelectorAll('span.rounded-full.bg-gradient-to-b').length
    ).toBe(8);
  });

  it('数轴：从 0 标到 max，带蛙和箭头', () => {
    render(<QuestionVisual visual={{ kind: 'numberLine', max: 10, hops: [{ from: 2, to: 5 }] }} />);
    const svg = screen.getByTestId('number-line');
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('text').length).toBe(12); // 0..10 + 一只蛙
    expect(svg.querySelector('polygon')).not.toBeNull();
  });

  it('分组：count 个图标里 crossed 个被划掉', () => {
    const { container } = render(
      <QuestionVisual
        visual={{ kind: 'groups', groups: [{ emoji: '🎒', count: 5, crossed: 4 }] }}
      />
    );
    expect(screen.getByTestId('groups').textContent).toContain('🎒');
    // 4 个 ✕ 覆盖标记，5 个图标变灰
    expect(container.querySelectorAll('.grayscale').length).toBe(4);
  });

  it('数一数：几种图形就画几组，不写数量文字', () => {
    const { container } = render(
      <QuestionVisual
        visual={{
          kind: 'shapes',
          shapes: [
            { shape: 'sphere', count: 2 },
            { shape: 'cube', count: 3 },
          ],
        }}
      />
    );
    expect(container.querySelectorAll('[data-shape="sphere"] svg').length).toBe(2);
    expect(container.querySelectorAll('[data-shape="cube"] svg').length).toBe(3);
    expect(screen.getByTestId('shapes').textContent).toBe('');
  });

  it('阅读片段带标题和正文', () => {
    render(<QuestionVisual visual={{ kind: 'passage', title: '小蜗牛', text: '春天来了。' }} />);
    expect(screen.getByText('小蜗牛')).toBeInTheDocument();
    expect(screen.getByText('春天来了。')).toBeInTheDocument();
  });
});
