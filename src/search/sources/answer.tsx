import Icon, { type IconName } from '../../components/Icons';
import { t } from '../../i18n';
import type { SearchContext, SearchSource } from '../types';

/**
 * A quick answer (calculator, date math): shown inline after the query as a
 * gray chip, and as one row whose Enter copies the result.
 */
export function answerSource(id: string, title: () => string, icon: IconName, answerOf: (ctx: SearchContext) => string | null): SearchSource {
  return {
    id,
    get enterLabel() {
      return t('enter.copy');
    },
    title,
    answer: answerOf,
    search(ctx) {
      const answer = answerOf(ctx);
      if (answer === null) return [];
      return [
        {
          key: 'result',
          score: 1,
          icon: <Icon name={icon} size={15} />,
          title: answer,
          preview: (
            <span className="finder__result">
              <span className="card__course finder__editor-chip finder__chip--gray">{answer}</span>
              <span className="finder__sub">{t('src.copyHint', { query: ctx.query.trim() })}</span>
            </span>
          ),
          onSelect: () => {
            void navigator.clipboard?.writeText(answer).catch(() => {});
          },
        },
      ];
    },
  };
}
