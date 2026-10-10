import Icon from '../../components/Icons';
import { evaluate, formatNumber } from '../calc';
import type { SearchContext, SearchSource } from '../types';

function result(ctx: SearchContext): string | null {
  const value = evaluate(ctx.query);
  return value === null ? null : formatNumber(value);
}

/** Quick answer: `1+1` shows `= 2` inline in the bar; Enter copies the result. */
export const calculatorSource: SearchSource = {
  id: 'calculator',
  title: () => 'Calculator',
  answer: result,
  search(ctx) {
    const answer = result(ctx);
    if (answer === null) return [];
    return [
      {
        key: 'result',
        score: 1,
        icon: <Icon name="calculator" size={15} />,
        title: answer,
        subtitle: `${ctx.query.trim()} · Enter copies the result`,
        onSelect: () => {
          void navigator.clipboard?.writeText(answer).catch(() => {});
        },
      },
    ];
  },
};
